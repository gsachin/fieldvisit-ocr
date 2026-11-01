from __future__ import annotations

from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import parse_json_object
from app.main import create_app
from app.validation import normalize_customer

AUTH = {"Authorization": "Bearer test-token"}


class FakeLLM:
    async def extract(self, ocr_text: str, locale: str = "en-IN"):
        assert ocr_text
        data = normalize_customer(
            {
                "company": "Anita Medical Systems",
                "contacts": [
                    {
                        "name": "Rahul Sharma",
                        "designation": "Sales Manager",
                        "phones": ["+91 98765 43210", "020 1234 5678"],
                        "mobiles": [],
                        "emails": ["rahul.sharma@example.com"],
                        "fax": [],
                        "websites": ["www.example.com"],
                        "addresses": [],
                        "supported_services": [],
                    }
                ],
                "offices": [
                    {
                        "label": "Head Office",
                        "phones": [],
                        "mobiles": [],
                        "emails": [],
                        "fax": [],
                        "websites": [],
                        "addresses": ["12 MG Road, Pune"],
                        "supported_services": [],
                    }
                ],
                "city": "Pune",
                "state": "Maharashtra",
                "country": "India",
                "warnings": [],
            }
        )
        return data, {"prompt_tokens": 10, "completion_tokens": 5}

    async def health(self):
        return True, "ok"

    async def warmup(self):
        return True

    async def aclose(self):
        return None


def make_client(tmp_path, rate_limit=100):
    settings = Settings(
        require_auth=True,
        api_tokens="test-token",
        rate_limit_per_minute=rate_limit,
        data_dir=str(tmp_path),
        database_url=f"sqlite:///{tmp_path}/legacy.db",
        auto_create_tables=True,
        attachment_dir=str(tmp_path / "attachments"),
    )
    app = create_app(settings=settings, llm=FakeLLM())
    return TestClient(app)


def test_health_is_public(tmp_path):
    with make_client(tmp_path) as client:
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_openapi_exposes_nested_contract(tmp_path):
    with make_client(tmp_path) as client:
        spec = client.get("/openapi.json").json()
    schemas = spec["components"]["schemas"]
    customer_props = schemas["CustomerData"]["properties"]
    contact_props = schemas["ContactData"]["properties"]
    office_props = schemas["OfficeData"]["properties"]
    assert {
        "contacts",
        "offices",
        "mobile_numbers",
        "fax_numbers",
        "supported_services",
        "locality",
        "verification",
        "auto_fixes",
    }.issubset(customer_props)
    assert "supported_services" in contact_props
    assert "supported_services" in office_props
    assert schemas["ExtractRequest"]["properties"]["schema_version"]["default"] == "3.1"
    assert "HealthResponse" in schemas


def test_extract_requires_token(tmp_path):
    with make_client(tmp_path) as client:
        response = client.post("/v1/extract", json={"ocr_text": "hello"})
    assert response.status_code == 401


def test_extract_returns_nested_contacts_and_flat_views(tmp_path):
    with make_client(tmp_path) as client:
        response = client.post(
            "/v1/extract",
            headers=AUTH,
            json={"ocr_text": "Rahul Sharma Sales Manager +91 98765 43210"},
        )
    assert response.status_code == 200
    body = response.json()
    data = body["data"]
    assert data["company"] == "Anita Medical Systems"
    assert data["name"] == "Rahul Sharma"
    assert data["contacts"][0]["designation"] == "Sales Manager"
    assert data["contacts"][0]["phones"] == ["020 1234 5678"]
    assert data["contacts"][0]["mobiles"] == ["+91 98765 43210"]
    assert data["offices"][0]["label"] == "Head Office"
    assert data["phone_numbers"] == ["020 1234 5678", "+91 98765 43210"]
    assert data["mobile_numbers"] == ["+91 98765 43210"]
    assert data["emails"] == ["rahul.sharma@example.com"]
    assert data["addresses"] == ["Head Office: 12 MG Road, Pune"]
    assert data["websites"] == ["www.example.com"]
    assert data["phone_number"] == "020 1234 5678"
    assert any("mobile" in fix for fix in data["auto_fixes"])
    assert body["meta"]["model"]
    assert response.headers["X-Request-ID"]


def test_extract_rejects_long_text(tmp_path):
    with make_client(tmp_path) as client:
        response = client.post(
            "/v1/extract",
            headers=AUTH,
            json={"ocr_text": "x" * 9000},
        )
    assert response.status_code == 413


def test_rate_limit(tmp_path):
    with make_client(tmp_path, rate_limit=1) as client:
        first = client.post(
            "/v1/extract", headers=AUTH, json={"ocr_text": "first"}
        )
        second = client.post(
            "/v1/extract", headers=AUTH, json={"ocr_text": "second"}
        )
    assert first.status_code == 200
    assert second.status_code == 429
    assert "Retry-After" in second.headers


def test_visit_upsert_and_list(tmp_path):
    payload = {        "id": "visit-12345678",
        "employee_id": "emp-1",
        "name": "Rahul Sharma",
        "company": "Anita Medical Systems",
        "phone_number": "+91 98765 43210",
        "phone_numbers": ["+91 98765 43210"],
        "emails": ["rahul.sharma@example.com"],
        "addresses": ["12 MG Road, Pune"],
        "contacts": [
            {
                "name": "Rahul Sharma",
                "designation": "Sales Manager",
                "phones": ["+91 98765 43210"],
                "mobiles": [],
                "emails": ["rahul.sharma@example.com"],
                "fax": [],
                "websites": [],
                "addresses": [],
                "supported_services": [],
            }
        ],
        "offices": [],
        "submitted_at": "2026-10-31T10:00:00+00:00",
    }
    with make_client(tmp_path) as client:
        stored = client.post("/v1/visits", headers=AUTH, json=payload)
        listed = client.get("/v1/visits", headers=AUTH)
    assert stored.status_code == 200
    assert stored.json()["id"] == "visit-12345678"
    assert listed.status_code == 200
    assert listed.json()["count"] == 1
    assert listed.json()["items"][0]["company"] == "Anita Medical Systems"


def test_visit_delete_is_idempotent(tmp_path):
    payload = {"id": "visit-delete-1", "company": "Anita Medical Systems"}
    with make_client(tmp_path) as client:
        assert client.post("/v1/visits", headers=AUTH, json=payload).status_code == 200
        first = client.delete("/v1/visits/visit-delete-1", headers=AUTH)
        second = client.delete("/v1/visits/visit-delete-1", headers=AUTH)
        listed = client.get("/v1/visits", headers=AUTH)
    assert first.status_code == 204
    assert second.status_code == 204
    assert listed.json()["count"] == 0


def test_parse_json_object_handles_fences():
    assert parse_json_object('```json\n{"name": "A"}\n```') == {"name": "A"}
    assert parse_json_object('Here you go: {"name": "B"}') == {"name": "B"}


def test_validation_normalizes_multiple_contacts():
    data = normalize_customer(
        {
            "company": "Jeevani Enterprises",
            "contacts": [
                {
                    "name": "Kedar Thakar",
                    "designation": None,
                    "phones": ["9890644998 8412911675"],
                    "mobiles": [],
                    "emails": ["sanjeevanienterprises12 @gmail.com"],
                    "fax": [],
                    "websites": ["www.jeevani.in"],
                    "addresses": [],
                    "supported_services": [],
                }
            ],
            "offices": [
                {
                    "label": None,
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": [
                        "Shop No.4 Reshma Apt, Kashinath-Patil Nagar, Pune - 411043"
                    ],
                    "supported_services": [],
                }
            ],
            "city": None,
            "state": "411043",
            "country": None,
            "warnings": [],
        }
    )
    assert data.company == "Jeevani Enterprises"
    assert data.contacts[0].phones == []
    assert data.contacts[0].mobiles == ["9890644998", "8412911675"]
    assert data.phone_numbers == ["9890644998", "8412911675"]
    assert data.emails == ["sanjeevanienterprises12@gmail.com"]
    assert data.websites == ["www.jeevani.in"]
    assert data.addresses == [
        "Shop No.4 Reshma Apt, Kashinath-Patil Nagar, Pune - 411043"
    ]
    assert data.state is None
    assert any("State" in warning for warning in data.warnings)


def test_validation_preserves_company_and_multiple_offices():
    data = normalize_customer(
        {
            "company": "PHOENIX Electricals & Solar",
            "contacts": [
                {
                    "name": "Pradeep Patil",
                    "designation": "Partner",
                    "phones": [],
                    "mobiles": ["+91 9975015316"],
                    "emails": ["pradeep.patil1414@gmail.com"],
                    "fax": [],
                    "websites": [],
                    "addresses": [],
                    "supported_services": [],
                }
            ],
            "offices": [
                {
                    "label": "Head Office",
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": [
                        "First Floor, Above Federal Bank, Om Sai Paradise, Ambadi Naka, Tal. Bhivandi, Dist. Thane, Pin - 421 302."
                    ],
                    "supported_services": [],
                },
                {
                    "label": "Pune Office",
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": [
                        "602,603, 6th Floor, Swojan One, CTS 778, Paud Road, Kothrud, Ideal Colony, Pune - 411 029."
                    ],
                    "supported_services": [],
                },
            ],
            "city": None,
            "state": None,
            "country": None,
            "warnings": [],
        }
    )
    assert data.company == "PHOENIX Electricals & Solar"
    assert data.name == "Pradeep Patil"
    assert data.designation == "Partner"
    assert data.mobile_numbers == ["+91 9975015316"]
    assert data.phone_numbers == ["+91 9975015316"]
    assert len(data.offices) == 2
    assert data.addresses[0].startswith("Head Office:")
    assert data.addresses[1].startswith("Pune Office:")


def test_validation_supports_two_contacts_and_services():
    data = normalize_customer(
        {
            "company": "Matoshree Graphics",
            "contacts": [
                {
                    "name": "Nitin Parihar",
                    "designation": None,
                    "phones": [],
                    "mobiles": ["98 60 320 988"],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": [],
                    "supported_services": [],
                },
                {
                    "name": "Maganlal Bhati",
                    "designation": None,
                    "phones": [],
                    "mobiles": ["80 07 735 640"],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": [],
                    "supported_services": [],
                },
            ],
            "offices": [
                {
                    "label": None,
                    "phones": [],
                    "mobiles": [],
                    "emails": ["matoshree2018@gmail.com"],
                    "fax": [],
                    "websites": [],
                    "addresses": [
                        "658/9, Krishnanagar, VIT Hostel Chowk, Bibwewadi, Pune-37"
                    ],
                    "supported_services": [
                        "Flex Printing",
                        "Star Printing",
                        "Vinyl Printing",
                        "LED Board",
                        "Hoardings",
                        "Backlite Printing",
                        "One Way Vision",
                        "Visiting card",
                    ],
                }
            ],
            "city": "Pune",
            "state": None,
            "country": None,
            "warnings": [],
        }
    )
    assert [contact.name for contact in data.contacts] == [
        "Nitin Parihar",
        "Maganlal Bhati",
    ]
    assert len(data.mobile_numbers) == 2
    assert "Flex Printing" in data.supported_services
    assert len(data.supported_services) == 8


def test_validation_flags_bad_email_and_empty_result():
    data = normalize_customer(
        {
            "company": None,
            "contacts": [
                {
                    "name": "  ",
                    "designation": None,
                    "phones": [],
                    "mobiles": [],
                    "emails": ["not-an-email"],
                    "fax": [],
                    "websites": [],
                    "addresses": [],
                    "supported_services": [],
                }
            ],
            "offices": [],
            "warnings": [],
        }
    )
    assert data.email is None
    assert data.name is None
    assert any("email" in fix.casefold() for fix in data.auto_fixes)
    assert not any("Email" in warning for warning in data.warnings)

    empty = normalize_customer({"contacts": [], "offices": []})
    assert any("No customer fields" in warning for warning in empty.warnings)


def test_validation_rejects_email_fragment_as_designation():
    data = normalize_customer(
        {
            "contacts": [
                {
                    "name": "Kedar Thakar",
                    "designation": "sanjeevanienterprises12",
                    "phones": [],
                    "mobiles": [],
                    "emails": ["sanjeevanienterprises12@gmail.com"],
                    "fax": [],
                    "websites": [],
                    "addresses": [],
                    "supported_services": [],
                }
            ],
            "offices": [],
        }
    )
    assert data.contacts[0].designation is None
    assert any("Designation" in warning for warning in data.warnings)


def test_validation_rejects_a_pincode_in_country():
    data = normalize_customer(
        {
            "company": None,
            "contacts": [],
            "offices": [
                {
                    "label": None,
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": [
                        "Near Bhoipalli, A/P Bori, Tal - Indapur, Dist - Pune, Maharashtra - 413 104"
                    ],
                    "supported_services": [],
                }
            ],
            "country": "413 104",
            "warnings": [],
        }
    )
    assert data.country is None
    assert any("Country" in warning for warning in data.warnings)


def test_validation_rejects_a_city_in_country():
    data = normalize_customer(
        {
            "company": None,
            "contacts": [],
            "offices": [],
            "country": "Pune",
            "warnings": [],
        }
    )
    assert data.country is None
    assert any("Country" in warning for warning in data.warnings)

    india = normalize_customer(
        {
            "company": None,
            "contacts": [],
            "offices": [],
            "country": "India",
            "warnings": [],
        }
    )
    assert india.country == "India"


def test_validation_separates_auto_fixes_and_recovers_locality():
    ocr_text = (
        "GEETA KALE\n"
        "Ghar Kaam Maushi in BAVDHAN\n"
        "7558432232\n"
        "Aadhaar Card verified\n"
        "Bhandi : Rs.800 PM\n"
        "Jhadu-Pocha : Rs.800 PM\n"
        "Kapde Dhuna : Rs.800 PM\n"
        "Roti making : Rs.1000 PM\n"
        "Other Kaam if required : Dusting, Vegetable Cutting etc."
    )
    data = normalize_customer(
        {
            "company": "GEETA KALE",
            "contacts": [
                {
                    "name": "GEETA KALE",
                    "designation": "Ghar Kaam Maushi in BAVDHAN",
                    "phones": ["7558432232"],
                    "mobiles": [],
                    "emails": ["aadharcards verified@gmail.com"],
                    "fax": [],
                    "websites": [],
                    "addresses": ["Ghar Kaam Maushi in BAVDHAN"],
                    "supported_services": [
                        "Bhandi : Rs.800 PM",
                        "Jhadu-Pocha : Rs.800 PM",
                        "Jhadu-Pocha: Rs.800 PM",
                        "Aadhaar Card verified",
                    ],
                }
            ],
            "offices": [],
            "city": None,
            "state": None,
            "country": None,
            "warnings": [],
        },
        ocr_text,
    )

    assert data.company is None
    assert data.name == "GEETA KALE"
    assert data.designation == "Ghar Kaam Maushi"
    assert data.locality == "Bavdhan"
    assert data.contacts[0].designation == "Ghar Kaam Maushi"
    assert data.contacts[0].phones == []
    assert data.contacts[0].mobiles == ["7558432232"]
    assert data.mobile_numbers == ["7558432232"]
    assert data.emails == []
    assert data.addresses == []
    assert data.verification == ["Aadhaar Card verified"]
    assert data.supported_services == [
        "Bhandi: Rs.800 PM",
        "Jhadu-Pocha: Rs.800 PM",
        "Kapde Dhuna: Rs.800 PM",
        "Roti making: Rs.1000 PM",
    ]
    assert data.warnings == []
    lower_fixes = [fix.casefold() for fix in data.auto_fixes]
    assert any("email" in fix for fix in lower_fixes)
    assert any("company" in fix for fix in lower_fixes)
    assert any("locality" in fix for fix in lower_fixes)
    assert any("mobile" in fix for fix in lower_fixes)
    assert any("address" in fix for fix in lower_fixes)

    # "in Charge" is part of a role, not a locality.
    not_a_place = normalize_customer(
        {
            "contacts": [
                {
                    "name": "A Person",
                    "designation": "Manager in Charge",
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": [],
                    "supported_services": [],
                }
            ],
            "offices": [],
            "warnings": [],
        },
        "A Person\nManager in Charge",
    )
    assert not_a_place.locality is None
    assert not_a_place.contacts[0].designation == "Manager in Charge"


def test_verification_needs_a_credential_not_an_office_label():
    data = normalize_customer(
        {
            "contacts": [],
            "offices": [
                {
                    "label": "Registered Office",
                    "phones": [],
                    "mobiles": [],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": ["12 MG Road, Pune"],
                    "supported_services": [],
                }
            ],
            "warnings": [],
        },
        "Registered Office: 12 MG Road, Pune\nISO 9001:2015 Certified",
    )
    assert data.verification == ["ISO 9001:2015 Certified"]


def test_locality_repeated_as_an_address_is_removed():
    data = normalize_customer(
        {
            "contacts": [
                {
                    "name": "Geeta Kale",
                    "designation": "Cook in BAVDHAN",
                    "phones": [],
                    "mobiles": ["7558432232"],
                    "emails": [],
                    "fax": [],
                    "websites": [],
                    "addresses": ["BAVDHAN"],
                    "supported_services": [],
                }
            ],
            "offices": [],
            "warnings": [],
        },
        "Geeta Kale\nCook in BAVDHAN\n7558432232\nBAVDHAN",
    )
    assert data.designation == "Cook"
    assert data.locality == "Bavdhan"
    assert data.addresses == []
    assert any("locality" in fix.casefold() for fix in data.auto_fixes)
