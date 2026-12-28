from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GATEWAY = ROOT / "supabase" / "functions" / "acerola-ai-gateway" / "index.ts"


def test_provider_attempts_have_independent_abort_signals():
    source = GATEWAY.read_text(encoding="utf-8")
    assert "function createProviderAttempt()" in source
    assert "attempt.controller.signal" in source
    assert "clearTimeout(attempt.timer)" in source
    assert "clearTimeout(timer)" not in source


def test_provider_fallback_has_a_bounded_total_budget():
    source = GATEWAY.read_text(encoding="utf-8")
    assert "PROVIDER_BUDGET_MS=26000" in source
    assert "PROVIDER_ATTEMPT_TIMEOUT_MS=12000" in source
    assert "Date.now()>=providerDeadline" in source


def test_both_providers_have_a_primary_and_fallback_model():
    source = GATEWAY.read_text(encoding="utf-8")
    assert '["gpt-6-luna",false],["gpt-6.1-sol",false]' in source
    assert '["gpt-6-astra",true],["gpt-6.1-sol",true]' in source
    assert 'searchRequested?["gemini-2.5-flash-lite"]:["gemini-3.8-flash","gemini-3.5-flash-lite"]' in source
    assert 'const providerOrder=allowOpenAIFallback?["gemini","openai"]:["gemini"];' in source


def test_provider_diagnostics_do_not_log_provider_error_bodies():
    source = GATEWAY.read_text(encoding="utf-8")
    assert 'console.warn("Acerola provider attempt failed"' in source
    assert "error_code:errorCode" in source
    assert 'console.error("Acerola provider failure",id,{provider:lastError?.provider' in source


def test_gateway_health_version_matches_next_deployment():
    source = GATEWAY.read_text(encoding="utf-8")
    assert 'version:"72"' in source

def test_auth_and_memory_lookups_cannot_block_ai_indefinitely():
    source = GATEWAY.read_text(encoding="utf-8")
    assert "signal:AbortSignal.timeout(6000)" in source
    assert "signal:AbortSignal.timeout(3000)" in source

def test_ci_deployment_is_explicit_and_noninteractive():
    workflow = (ROOT / ".github" / "workflows" / "supabase-functions.yml").read_text(encoding="utf-8")
    assert 'supabase functions deploy "$function" --remote="$SUPABASE_PROJECT_ID" --yes --use-api' in workflow

def test_gemini_is_primary_and_paid_fallback_is_owner_gated():
    source = GATEWAY.read_text(encoding="utf-8")
    assert 'return hasGemini ? "gemini" : "openai";' in source
    assert 'ownerContext.owner===true&&Deno.env.get("ACEROLA_ALLOW_PAID_CHAT")==="true"' in source
    assert 'ownerContext.owner===true&&Deno.env.get("ACEROLA_ALLOW_PAID_RESEARCH")==="true"' in source
    assert 'const providerOrder=allowOpenAIFallback?["gemini","openai"]:["gemini"];' in source


def test_gemini_research_uses_search_grounding_and_real_source_metadata():
    source = GATEWAY.read_text(encoding="utf-8")
    assert "if(useSearch) body.tools=[{google_search:{}}];" in source
    assert "groundingChunks" in source
    assert "web.uri" in source
    assert 'provider==="gemini"&&usedSearch?extractGeminiSources(result)' in source
    assert "FREE_RESEARCH_UNAVAILABLE" in source


def test_browser_does_not_repeat_provider_or_upstream_failures():
    source = (ROOT / "agent-core.js").read_text(encoding="utf-8")
    assert "setTimeout(() => controller.abort(), 30000)" in source
    assert "const retryable = /gateway network error|failed to fetch|network error/i.test(message);" in source
    assert "gateway returned 502|gateway returned 503|gateway returned 504" not in source


def test_engine_retries_are_opt_in_and_only_transient_failures_retry():
    source = (ROOT / "engine-runtime.js").read_text(encoding="utf-8")
    assert "options.retries == null ? 0" in source
    assert "const retryable = /gateway network error|failed to fetch|network|timed out|timeout/i.test" in source
