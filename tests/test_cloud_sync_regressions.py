from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_cloud_chat_sync_does_not_filter_by_message_content_in_url():
    source = (ROOT / "account-system.js").read_text(encoding="utf-8")
    assert ".select('role,content')" in source
    assert ".range(offset,offset+499)" in source
    assert "new Set(existingMessages.map" in source
    assert ".eq('content'," not in source
    assert "db.from('messages').insert(pending)" in source
