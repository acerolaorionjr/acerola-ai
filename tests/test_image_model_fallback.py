from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_image_generation_prefers_current_gpt_image_models_with_legacy_fallback():
    source = (ROOT / "supabase/functions/acerola-image/index.ts").read_text(encoding="utf-8")
    assert '"gpt-image-2.5-sunburst","gpt-image-2"' in source
    assert '"gpt-image-2.5-flare","gpt-image-2"' in source
    assert "model:imageModel" in source
    assert "r.status===401||r.status===403||r.status===429" in source
