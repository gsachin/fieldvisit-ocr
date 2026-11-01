from __future__ import annotations

from tests.conftest import ADMIN_PHONE, FIELD_PHONE


def _decision_body(decision: str = "approve") -> dict[str, object]:
    return {
        "decision": decision,
        "comment": "Checked against evidence.",
        "reviewer_phone": ADMIN_PHONE,
    }


def test_decision_replay_does_not_create_a_second_centre(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
):
    register_user(phone=FIELD_PHONE, key="reg-field")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="reg-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")

    submission = make_submission(key="sub-idem")
    extract_submission(submission["id"])
    proposal = make_proposal(submission["id"], key="proposal-idem")

    first = client.post(
        f"/v1/change-requests/{proposal['id']}/decision",
        json=_decision_body(),
        headers={**headers, "Idempotency-Key": "decision-idem"},
    )
    assert first.status_code == 200

    replay = client.post(
        f"/v1/change-requests/{proposal['id']}/decision",
        json=_decision_body(),
        headers={**headers, "Idempotency-Key": "decision-idem"},
    )
    assert replay.status_code == 200
    assert replay.headers["Idempotent-Replay"] == "true"
    assert replay.json()["centre_id"] == first.json()["centre_id"]

    centres = client.get("/v1/centres", headers=headers).json()["items"]
    assert len(centres) == 1


def test_decision_key_reuse_with_different_body_conflicts(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
):
    register_user(phone=FIELD_PHONE, key="reg-field-2")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="reg-admin-2")
    grant_role(ADMIN_PHONE, "master_data_admin")

    submission = make_submission(key="sub-idem-2")
    extract_submission(submission["id"])
    proposal = make_proposal(submission["id"], key="proposal-idem-2")

    first = client.post(
        f"/v1/change-requests/{proposal['id']}/decision",
        json=_decision_body("approve"),
        headers={**headers, "Idempotency-Key": "decision-idem-2"},
    )
    assert first.status_code == 200

    conflict = client.post(
        f"/v1/change-requests/{proposal['id']}/decision",
        json=_decision_body("reject"),
        headers={**headers, "Idempotency-Key": "decision-idem-2"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "IDEMPOTENCY_CONFLICT"
