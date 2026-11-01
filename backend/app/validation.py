from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Iterable

import pycountry

from app.schemas import CHANNEL_FIELDS, ContactData, CustomerData, OfficeData

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_NULLISH = {"", "null", "none", "n/a", "na", "unknown", "not available"}
_COUNTRY_ALIASES = {
    "usa": "United States",
    "u.s.a": "United States",
    "us": "United States",
    "uk": "United Kingdom",
    "u.k": "United Kingdom",
    "uae": "United Arab Emirates",
}
_TITLE_WORDS = {
    "partner", "director", "manager", "owner", "proprietor", "founder",
    "ceo", "cfo", "cto", "coo", "president", "chairman", "principal",
    "head", "lead", "executive", "officer", "engineer", "doctor", "dr",
    "mr", "mrs", "ms", "consultant", "architect", "accountant", "advocate",
    "professor", "teacher", "designer", "developer", "specialist",
    "coordinator", "supervisor", "administrator", "assistant",
    "representative", "agent", "dealer", "distributor", "wholesaler",
    "retailer", "sales", "marketing", "operations", "technician",
    "operator", "worker", "cook", "driver", "nurse", "pharmacist",
    "managing", "general", "deputy", "vice",
}
# Words that follow "in" / "near" in a role but are not places.
_ROLE_PLACE_STOPWORDS = {
    "addition", "admin", "administration", "business", "branch", "charge",
    "chief", "department", "design", "development", "division", "engineering",
    "factory", "finance", "general", "house", "hr", "it", "logistics",
    "maintenance", "management", "marketing", "office", "operations",
    "particular", "person", "plant", "production", "purchase", "quality",
    "research", "sales", "service", "services", "store", "support", "team",
    "the", "total", "training", "writing",
}

_PHONE_PREFIX_RE = re.compile(
    r"^\s*(phone|mobile|mob|tel|telephone|cell|contact|fax)\s*[:\-]?\s*",
    re.IGNORECASE,
)
_VERIFICATION_LINE_RE = re.compile(
    r"(?ix)"
    r"\b(?:aadhaar|aadhar|pan|gst|gstin|police|background|identity|kyc)\b"
    r"[^.\n]{0,30}\b(?:verified|verification|registered|linked)\b"
    r"|\biso\s*\d{4}(?::\d{4})?\b[^.\n]{0,20}\b(?:certified|verified)\b"
    r"|\bverified\b"
    r"|\b(?:licensed|licenced)\b"
)
_LOCALITY_SPLIT_RE = re.compile(
    r"^(?P<role>.+?)\s+(?:in|near)\s+(?P<place>[A-Za-z][A-Za-z .'\-]{2,40})$",
    re.IGNORECASE,
)


@dataclass
class ValidationNotes:
    """Separate actionable warnings from corrections already applied."""

    warnings: list[str] = field(default_factory=list)
    auto_fixes: list[str] = field(default_factory=list)

    def warn(self, message: str) -> None:
        if message not in self.warnings:
            self.warnings.append(message)

    def fix(self, message: str) -> None:
        if message not in self.auto_fixes:
            self.auto_fixes.append(message)

    def extend_warnings(self, messages: Iterable[str]) -> None:
        for message in messages:
            self.warn(message)


def _clean_string(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        value = str(value)
    value = value.strip()
    if value.lower() in _NULLISH:
        return None
    return value or None


def _as_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [value]
    if isinstance(value, (list, tuple, set)):
        return [str(item) for item in value if item is not None]
    return [str(value)]


def _as_dicts(value: Any) -> list[dict[str, Any]]:
    if isinstance(value, dict):
        return [value]
    if isinstance(value, (list, tuple)):
        return [item for item in value if isinstance(item, dict)]
    return []


def _dedupe(values: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        key = value.casefold()
        if key not in seen:
            seen.add(key)
            result.append(value)
    return result


def _dedupe_services(values: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        key = re.sub(r"\s+", " ", value).strip().casefold().replace(" :", ":")
        if key not in seen:
            seen.add(key)
            result.append(value)
    return result


def _phone_digits(value: str) -> int:
    return sum(char.isdigit() for char in value)


def _normalized_text(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip().casefold()


def _present_in_text(ocr_text: str | None, value: str | None) -> bool:
    if not ocr_text or not value:
        return True
    return _normalized_text(value) in _normalized_text(ocr_text)


def _split_phone_value(value: str) -> list[str]:
    segments = re.split(r"[\n,;|/]+", value)
    result: list[str] = []
    for segment in segments:
        tokens = segment.split()
        if len(tokens) <= 1:
            result.append(segment)
            continue
        long_indices = {
            index for index, token in enumerate(tokens) if _phone_digits(token) >= 7
        }
        if len(long_indices) <= 1:
            result.append(segment)
            continue
        current: list[str] = []
        for index, token in enumerate(tokens):
            if index in long_indices and current and any(
                _phone_digits(item) for item in current
            ):
                result.append(" ".join(current))
                current = [token]
            else:
                current.append(token)
        if current:
            result.append(" ".join(current))
    return result


def _normalize_phone(value: str) -> str | None:
    cleaned = _PHONE_PREFIX_RE.sub("", value).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = cleaned.strip(" .:-")
    return cleaned if _phone_digits(cleaned) else None


def _normalize_phone_list(
    values: Iterable[str], notes: ValidationNotes
) -> list[str]:
    phones: list[str] = []
    seen: set[str] = set()
    for raw in values:
        for part in _split_phone_value(raw):
            phone = _normalize_phone(part)
            if not phone:
                continue
            key = re.sub(r"\D", "", phone)
            if key in seen:
                continue
            seen.add(key)
            phones.append(phone)
            if not 7 <= len(key) <= 15:
                notes.warn("Phone number does not look complete; please confirm it.")
    return phones


def _normalize_email_list(
    values: Iterable[str], notes: ValidationNotes
) -> list[str]:
    emails: list[str] = []
    for raw in values:
        for part in re.split(r"[\n,;]+", raw):
            email = re.sub(r"\s*@\s*", "@", part)
            email = re.sub(r"\s*\.\s*", ".", email).strip()
            if not email:
                continue
            if _EMAIL_RE.match(email):
                emails.append(email)
            else:
                notes.fix("Removed email text that did not look like a valid address.")
    return _dedupe(emails)


def _normalize_addresses(values: Iterable[str]) -> list[str]:
    addresses: list[str] = []
    for raw in values:
        for part in re.split(r"[\n;]+", raw):
            cleaned = _clean_string(part)
            if cleaned:
                addresses.append(cleaned)
    return _dedupe(addresses)


def _looks_like_website(value: str) -> bool:
    cleaned = value.strip()
    if not cleaned or " " in cleaned:
        return False
    lowered = cleaned.casefold()
    if lowered.startswith(("http://", "https://", "www.")):
        return True
    return "." in cleaned and not cleaned.replace(".", "").isdigit()


def _normalize_websites(
    values: Iterable[str], notes: ValidationNotes
) -> list[str]:
    websites: list[str] = []
    for raw in values:
        for part in re.split(r"[\n,;]+", raw):
            cleaned = _clean_string(part)
            if not cleaned:
                continue
            if _looks_like_website(cleaned):
                websites.append(cleaned)
            else:
                notes.fix("Removed a website value that did not look valid.")
    return _dedupe(websites)


_RATE_LINE_RE = re.compile(
    r"(?im)^\s*([A-Za-z][A-Za-z0-9 /&().'\-]{1,40}?)\s*[:\-]\s*Rs\.?\s*([\d,]+)\s*(PM|P\.M\.|per month|monthly)?\s*$"
)


def _extract_rate_services(ocr_text: str | None) -> list[str]:
    if not ocr_text:
        return []
    services: list[str] = []
    for match in _RATE_LINE_RE.finditer(ocr_text):
        name = re.sub(r"\s+", " ", match.group(1)).strip(" .:-")
        price = match.group(2).replace(",", "")
        period = (match.group(3) or "").strip()
        if name:
            services.append(f"{name}: Rs.{price} {period}".strip())
    return _dedupe_services(services)


def _looks_like_verification(value: str) -> bool:
    if not _VERIFICATION_LINE_RE.search(value):
        return False
    return (
        len(value.split()) <= 10
        and "@" not in value
        and not re.search(r"\bRs\.?\b", value, re.IGNORECASE)
    )


def _normalize_services(
    values: Iterable[str], ocr_text: str | None, notes: ValidationNotes
) -> list[str]:
    services: list[str] = []
    for raw in values:
        for part in re.split(r"[\n,;]+", raw):
            cleaned = _clean_string(part)
            if not cleaned:
                continue
            if _looks_like_verification(cleaned):
                notes.fix("Removed a verification note from the services list.")
                continue
            if _present_in_text(ocr_text, cleaned):
                services.append(cleaned)
    return _dedupe_services(services)


def _looks_like_title(value: str) -> bool:
    words = {word.strip(".,:;-()").casefold() for word in value.split()}
    return bool(words & _TITLE_WORDS)


def _designation_warnings(designation: str | None, emails: list[str]) -> list[str]:
    if not designation:
        return []
    local_parts = {email.split("@", 1)[0].casefold() for email in emails if "@" in email}
    if "@" in designation or designation.casefold() in local_parts:
        return ["Designation looked like part of an email; please confirm it."]
    if not any(char.isalpha() for char in designation) and _phone_digits(designation) >= 7:
        return ["Designation looked like a phone number; please confirm it."]
    return []


def _drop_fax_duplicates(fax: list[str], phones: list[str], mobiles: list[str]) -> list[str]:
    voice = {re.sub(r"\D", "", number) for number in phones + mobiles}
    return [
        number
        for number in fax
        if re.sub(r"\D", "", number) not in voice
    ]


def _dedupe_voice_channels(phones: list[str], mobiles: list[str]) -> tuple[list[str], list[str]]:
    mobile_digits = {re.sub(r"\D", "", number) for number in mobiles}
    return (
        [phone for phone in phones if re.sub(r"\D", "", phone) not in mobile_digits],
        mobiles,
    )


def _indian_local_digits(value: str) -> str:
    digits = re.sub(r"\D", "", value)
    if len(digits) == 12 and digits.startswith("91"):
        return digits[2:]
    if len(digits) == 13 and digits.startswith("091"):
        return digits[3:]
    if len(digits) == 11 and digits.startswith("0") and digits[1:2] in {"6", "7", "8", "9"}:
        return digits[1:]
    return digits


def _is_mobile_number(value: str) -> bool:
    digits = _indian_local_digits(value)
    return len(digits) == 10 and digits[0] in "6789"


def _is_landline_number(value: str) -> bool:
    digits = re.sub(r"\D", "", value)
    if not digits:
        return False
    if digits.startswith(("1800", "1860")):
        return True
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        return True
    return len(digits) == 10 and digits[0] in "12345"


def _classify_voice_channels(
    phones: list[str], mobiles: list[str], notes: ValidationNotes
) -> tuple[list[str], list[str]]:
    kept_phones: list[str] = []
    moved_to_mobiles: list[str] = []
    for phone in phones:
        if _is_mobile_number(phone):
            moved_to_mobiles.append(phone)
        else:
            kept_phones.append(phone)

    kept_mobiles: list[str] = []
    moved_to_phones: list[str] = []
    for mobile in mobiles:
        if _is_landline_number(mobile) and not _is_mobile_number(mobile):
            moved_to_phones.append(mobile)
        else:
            kept_mobiles.append(mobile)

    if moved_to_mobiles:
        notes.fix("Moved a mobile number from the phone field to the mobile field.")
    if moved_to_phones:
        notes.fix("Moved a landline number from the mobile field to the phone field.")

    kept_phones.extend(moved_to_phones)
    kept_mobiles = moved_to_mobiles + kept_mobiles
    return _dedupe_voice_channels(_dedupe(kept_phones), _dedupe(kept_mobiles))


def _title_place(value: str) -> str:
    cleaned = re.sub(r"\s+", " ", value).strip(" .,-")
    if cleaned.isupper():
        return " ".join(word.capitalize() for word in cleaned.split())
    return cleaned


def _looks_like_locality(value: str) -> bool:
    cleaned = re.sub(r"\s+", " ", value).strip(" .,-")
    if not cleaned or len(cleaned) < 3 or len(cleaned) > 40:
        return False
    if any(char.isdigit() for char in cleaned) or "@" in cleaned:
        return False
    if not 1 <= len(cleaned.split()) <= 3:
        return False
    if _looks_like_title(cleaned):
        return False
    if cleaned.casefold() in _ROLE_PLACE_STOPWORDS:
        return False
    if len(cleaned) <= 3 and cleaned.isupper():
        return False
    candidate = _COUNTRY_ALIASES.get(cleaned.casefold(), cleaned)
    try:
        pycountry.countries.lookup(candidate)
    except LookupError:
        return True
    return False


def _locality_from_address(address: str, ocr_text: str | None) -> str | None:
    match = _LOCALITY_SPLIT_RE.match(address)
    if match:
        place = match.group("place").strip(" .,-")
        if _looks_like_locality(place) and _present_in_text(ocr_text, place):
            return _title_place(place)
    cleaned = re.sub(r"\s+", " ", address).strip(" .,-")
    if _looks_like_locality(cleaned) and _present_in_text(ocr_text, cleaned):
        return _title_place(cleaned)
    return None


def _split_designation_locality(
    contact: ContactData,
    ocr_text: str | None,
    notes: ValidationNotes,
    company: str | None,
) -> str | None:
    designation = contact.designation
    if not designation:
        return None
    match = _LOCALITY_SPLIT_RE.match(designation)
    if not match:
        return None
    role = match.group("role").strip(" .,-")
    place = match.group("place").strip(" .,-")
    if not role or not _looks_like_locality(place):
        return None
    if not _present_in_text(ocr_text, place):
        return None
    if company and place.casefold() in company.casefold():
        return None
    contact.designation = role
    title_place = _title_place(place)
    notes.fix(f"Moved locality '{title_place}' out of the designation.")
    return title_place


def _extract_verification(ocr_text: str | None) -> list[str]:
    if not ocr_text:
        return []
    found: list[str] = []
    for line in ocr_text.splitlines():
        cleaned = re.sub(r"\s+", " ", line).strip(" .:-•*")
        if not cleaned or len(cleaned) > 80 or len(cleaned.split()) > 10:
            continue
        if "@" in cleaned:
            continue
        if re.search(r"\bRs\.?\b|\bPM\b", cleaned, re.IGNORECASE):
            continue
        if " " not in cleaned and _looks_like_website(cleaned):
            continue
        if not _VERIFICATION_LINE_RE.search(cleaned):
            continue
        # A phone number glued to the note is a contact line, not a verification.
        if re.search(r"\d{7,}", re.sub(r"[\s\-]", "", cleaned)):
            continue
        found.append(cleaned)
        if len(found) >= 10:
            break
    return _dedupe(found)


def _normalize_contact(
    raw: dict[str, Any], ocr_text: str | None = None
) -> tuple[ContactData | None, ValidationNotes]:
    notes = ValidationNotes()
    phones = _normalize_phone_list(_as_list(raw.get("phones")), notes)
    mobiles = _normalize_phone_list(_as_list(raw.get("mobiles")), notes)
    fax_raw = _normalize_phone_list(_as_list(raw.get("fax")), notes)
    phones, mobiles = _classify_voice_channels(phones, mobiles, notes)
    fax = _drop_fax_duplicates(fax_raw, phones, mobiles)
    if len(fax) < len(fax_raw):
        notes.fix("Removed a fax number that duplicated a phone number.")
    emails = _normalize_email_list(_as_list(raw.get("emails")), notes)

    addresses = _normalize_addresses(_as_list(raw.get("addresses")))
    kept_addresses = [
        address for address in addresses if not _looks_like_verification(address)
    ]
    if len(kept_addresses) < len(addresses):
        notes.fix("Removed a verification note from the address field.")

    designation = _clean_string(raw.get("designation"))
    designation_warnings = _designation_warnings(designation, emails)
    if (
        designation
        and not designation_warnings
        and any(char.isdigit() for char in designation)
        and not _looks_like_title(designation)
    ):
        designation_warnings.append(
            "Designation looked like a company fragment or code; please confirm it."
        )
    if designation_warnings:
        designation = None
    notes.extend_warnings(designation_warnings)

    contact = ContactData(
        name=_clean_string(raw.get("name")),
        designation=designation,
        phones=phones,
        mobiles=mobiles,
        emails=emails,
        fax=fax,
        websites=_normalize_websites(_as_list(raw.get("websites")), notes),
        addresses=kept_addresses,
        supported_services=_normalize_services(
            _as_list(raw.get("supported_services")), ocr_text, notes
        ),
    )
    if contact.name and _looks_like_title(contact.name) and not contact.designation:
        contact.designation = contact.name
        contact.name = None
        notes.fix("Moved a job title from the name field into the designation.")

    if not any(
        [
            contact.name,
            contact.designation,
            contact.phones,
            contact.mobiles,
            contact.emails,
            contact.fax,
            contact.websites,
            contact.addresses,
            contact.supported_services,
        ]
    ):
        return None, notes
    return contact, notes


def _normalize_office(
    raw: dict[str, Any], ocr_text: str | None = None
) -> tuple[OfficeData | None, ValidationNotes]:
    notes = ValidationNotes()
    phones = _normalize_phone_list(_as_list(raw.get("phones")), notes)
    mobiles = _normalize_phone_list(_as_list(raw.get("mobiles")), notes)
    fax_raw = _normalize_phone_list(_as_list(raw.get("fax")), notes)
    phones, mobiles = _classify_voice_channels(phones, mobiles, notes)
    fax = _drop_fax_duplicates(fax_raw, phones, mobiles)
    if len(fax) < len(fax_raw):
        notes.fix("Removed a fax number that duplicated a phone number.")
    emails = _normalize_email_list(_as_list(raw.get("emails")), notes)

    addresses = _normalize_addresses(_as_list(raw.get("addresses")))
    kept_addresses = [
        address for address in addresses if not _looks_like_verification(address)
    ]
    if len(kept_addresses) < len(addresses):
        notes.fix("Removed a verification note from the address field.")

    office = OfficeData(
        label=_clean_string(raw.get("label")),
        phones=phones,
        mobiles=mobiles,
        emails=emails,
        fax=fax,
        websites=_normalize_websites(_as_list(raw.get("websites")), notes),
        addresses=kept_addresses,
        supported_services=_normalize_services(
            _as_list(raw.get("supported_services")), ocr_text, notes
        ),
    )
    if not any(
        [
            office.label,
            office.phones,
            office.mobiles,
            office.emails,
            office.fax,
            office.websites,
            office.addresses,
            office.supported_services,
        ]
    ):
        return None, notes
    return office, notes


def _merge_contacts(
    contacts: list[ContactData], notes: ValidationNotes
) -> list[ContactData]:
    merged: list[ContactData] = []
    by_name: dict[str, ContactData] = {}
    for contact in contacts:
        key = contact.name.casefold() if contact.name else None
        if key and key in by_name:
            existing = by_name[key]
            for field in CHANNEL_FIELDS:
                values = getattr(existing, field) + getattr(contact, field)
                if field == "supported_services":
                    setattr(existing, field, _dedupe_services(values))
                else:
                    setattr(existing, field, _dedupe(values))
            if not existing.designation:
                existing.designation = contact.designation
            notes.fix("Merged a duplicate contact with the same name.")
        else:
            merged.append(contact)
            if key:
                by_name[key] = contact
    return merged


def normalize_customer(
    raw: dict[str, Any], ocr_text: str | None = None
) -> CustomerData:
    """Normalize nested contacts and offices without inventing values."""

    if not isinstance(raw, dict):
        raise ValueError("Model output must be a JSON object.")

    notes = ValidationNotes()
    for item in _as_list(raw.get("warnings")):
        text = _clean_string(item)
        if text:
            notes.warn(text)

    contacts: list[ContactData] = []
    for raw_contact in _as_dicts(raw.get("contacts")):
        contact, contact_notes = _normalize_contact(raw_contact, ocr_text)
        notes.warnings.extend(contact_notes.warnings)
        notes.auto_fixes.extend(contact_notes.auto_fixes)
        if contact:
            contacts.append(contact)
    contacts = _merge_contacts(contacts, notes)
    for contact in contacts:
        contact.phones, contact.mobiles = _dedupe_voice_channels(
            contact.phones, contact.mobiles
        )

    # A title-only contact is usually the model splitting "Partner" away from
    # the person. Donate the title to the primary contact, then drop the husk.
    title_only = [
        contact
        for contact in contacts
        if not contact.name
        and contact.designation
        and not any(
            getattr(contact, field)
            for field in CHANNEL_FIELDS
            if field != "supported_services"
        )
    ]
    for donor in title_only:
        target = next(
            (contact for contact in contacts if contact.name and not contact.designation),
            None,
        )
        if target:
            target.designation = donor.designation
            donor.designation = None
            notes.fix("Moved a job title to the person's designation.")
    contacts = [
        contact
        for contact in contacts
        if contact.name
        or contact.designation
        or any(getattr(contact, field) for field in CHANNEL_FIELDS)
    ]

    offices: list[OfficeData] = []
    for raw_office in _as_dicts(raw.get("offices")):
        office, office_notes = _normalize_office(raw_office, ocr_text)
        notes.warnings.extend(office_notes.warnings)
        notes.auto_fixes.extend(office_notes.auto_fixes)
        if office:
            office.phones, office.mobiles = _dedupe_voice_channels(
                office.phones, office.mobiles
            )
            offices.append(office)

    # The model often copies office addresses onto the contact. Keep the office
    # as the canonical place for those addresses.
    office_address_keys = {
        _normalized_text(address)
        for office in offices
        for address in office.addresses
    }
    if office_address_keys:
        for contact in contacts:
            contact.addresses = [
                address
                for address in contact.addresses
                if _normalized_text(address) not in office_address_keys
            ]

    company = _clean_string(raw.get("company"))
    locality = _clean_string(raw.get("locality"))
    derived_localities: list[str] = []
    for contact in contacts:
        place = _split_designation_locality(contact, ocr_text, notes, company)
        if place:
            derived_localities.append(place)

    if locality:
        if not _looks_like_locality(locality):
            notes.warn("Locality did not look like a place name; please confirm it.")
            locality = None
        elif not _present_in_text(ocr_text, locality):
            notes.warn("Locality was not clearly printed; please confirm it.")
            locality = None
        else:
            locality = _title_place(locality)
    if not locality and derived_localities:
        locality = derived_localities[0]
    if len({place.casefold() for place in derived_localities}) > 1:
        notes.warn("Contacts mention more than one locality; confirm the primary locality.")

    phones = _dedupe(
        [phone for contact in contacts for phone in contact.phones]
        + [phone for office in offices for phone in office.phones]
    )
    mobiles = _dedupe(
        [phone for contact in contacts for phone in contact.mobiles]
        + [phone for office in offices for phone in office.mobiles]
    )
    fax_numbers = _dedupe(
        [number for contact in contacts for number in contact.fax]
        + [number for office in offices for number in office.fax]
    )
    emails = _dedupe(
        [email for contact in contacts for email in contact.emails]
        + [email for office in offices for email in office.emails]
    )
    websites = _dedupe(
        [site for contact in contacts for site in contact.websites]
        + [site for office in offices for site in office.websites]
    )
    services = _dedupe_services(
        [service for contact in contacts for service in contact.supported_services]
        + [service for office in offices for service in office.supported_services]
    )
    parsed_rates = _extract_rate_services(ocr_text)
    if parsed_rates:
        target = contacts[0] if contacts else (offices[0] if offices else None)
        if target is not None:
            target.supported_services = _dedupe_services(
                parsed_rates + target.supported_services
            )
        services = _dedupe_services(
            [service for contact in contacts for service in contact.supported_services]
            + [service for office in offices for service in office.supported_services]
        )

    office_addresses: list[str] = []
    for office in offices:
        for address in office.addresses:
            if office.label and not address.casefold().startswith(office.label.casefold()):
                office_addresses.append(f"{office.label}: {address}")
            else:
                office_addresses.append(address)
    contact_addresses = [address for contact in contacts for address in contact.addresses]
    addresses = _dedupe(office_addresses if office_addresses else contact_addresses)

    primary_name = next((contact.name for contact in contacts if contact.name), None)
    if company and primary_name and company.casefold() == primary_name.casefold():
        notes.fix("Cleared a company name that duplicated the person's name.")
        company = None

    for contact in contacts:
        if not contact.designation:
            continue
        designation_key = _normalized_text(contact.designation)
        kept_addresses: list[str] = []
        for address in contact.addresses:
            address_key = _normalized_text(address)
            if locality and address_key == _normalized_text(locality):
                notes.fix("Removed an address that only repeated the locality.")
                continue
            if address_key == designation_key or (
                address_key.startswith(designation_key)
                and not any(char.isdigit() for char in address)
            ):
                if not locality:
                    recovered = _locality_from_address(address, ocr_text)
                    if recovered:
                        locality = recovered
                        notes.fix(
                            f"Recovered locality '{recovered}' from an address."
                        )
                notes.fix("Removed an address that only repeated a role or locality.")
                continue
            kept_addresses.append(address)
        contact.addresses = kept_addresses

    if not office_addresses:
        addresses = _dedupe(
            [address for contact in contacts for address in contact.addresses]
        )

    city = _clean_string(raw.get("city"))
    state = _clean_string(raw.get("state"))
    country = _clean_string(raw.get("country"))

    if company:
        local_parts = {
            email.split("@", 1)[0].casefold() for email in emails if "@" in email
        }
        if company.casefold() in local_parts:
            notes.warn("Company looked like part of an email; please confirm it.")
            company = None

    for field, label, value in (
        ("city", "City", city),
        ("state", "State", state),
        ("country", "Country", country),
    ):
        if value and value.replace(" ", "").isdigit():
            notes.warn(f"{label} looked like a numeric code; please confirm it.")
            if field == "city":
                city = None
            elif field == "state":
                state = None
            else:
                country = None
        elif value and not _present_in_text(ocr_text, value):
            notes.warn(f"{label} was not clearly printed; please confirm it.")
            if field == "city":
                city = None
            elif field == "state":
                state = None
            else:
                country = None

    if country:
        candidate = _COUNTRY_ALIASES.get(country.strip().lower(), country)
        try:
            pycountry.countries.lookup(candidate)
        except LookupError:
            notes.warn("Country did not match a known country; please confirm it.")
            country = None

    verification = _extract_verification(ocr_text)

    all_phone_numbers = _dedupe(phones + mobiles)
    if not any(
        [
            company,
            contacts,
            offices,
            locality,
            city,
            state,
            country,
            verification,
            all_phone_numbers,
            emails,
            addresses,
            websites,
            services,
        ]
    ):
        notes.warn("No customer fields could be extracted; enter them manually.")

    return CustomerData(
        company=company,
        contacts=contacts,
        offices=offices,
        phone_numbers=all_phone_numbers,
        mobile_numbers=mobiles,
        fax_numbers=fax_numbers,
        emails=emails,
        addresses=addresses,
        websites=websites,
        supported_services=services,
        locality=locality,
        city=city,
        state=state,
        country=country,
        verification=verification,
        warnings=_dedupe(notes.warnings),
        auto_fixes=_dedupe(notes.auto_fixes),
    )
