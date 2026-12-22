import { useEffect, useState } from 'react';
import { supabase } from './supabase';

type AuthorizationDetails = {
  authorization_id?: string;
  redirect_url?: string;
  redirect_uri?: string;
  scope?: string;
  client?: { name?: string; uri?: string; logo_uri?: string };
};

const oauthApi = (supabase.auth as any).oauth;

export default function OAuthConsent() {
  const authorizationId = new URLSearchParams(window.location.search).get('authorization_id');
  const [details, setDetails] = useState<AuthorizationDetails | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!authorizationId) {
        setError('The authorization request is missing its ID. Return to ChatGPT and try connecting again.');
        setLoading(false);
        return;
      }
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (!active) return;
      if (userError || !userData.user) {
        setSignedIn(false);
        setLoading(false);
        return;
      }
      setSignedIn(true);
      if (!oauthApi?.getAuthorizationDetails) {
        setError('The installed Supabase Auth client does not support OAuth consent yet. Update the StudyMate app and try again.');
        setLoading(false);
        return;
      }
      const { data, error: detailsError } = await oauthApi.getAuthorizationDetails(authorizationId);
      if (!active) return;
      if (detailsError || !data) {
        setError(detailsError?.message || 'This authorization request is invalid or has expired.');
      } else if (!('authorization_id' in data) && data.redirect_url) {
        window.location.assign(data.redirect_url);
        return;
      } else {
        setDetails(data);
      }
      setLoading(false);
    }
    load().catch(() => {
      if (active) {
        setError('Could not load the authorization request. Please try again.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [authorizationId]);

  async function decide(approve: boolean) {
    if (!authorizationId || !oauthApi) return;
    setBusy(true);
    setError('');
    try {
      const { data, error: decisionError } = approve
        ? await oauthApi.approveAuthorization(authorizationId)
        : await oauthApi.denyAuthorization(authorizationId);
      if (decisionError || !data?.redirect_url) {
        setError(decisionError?.message || 'Could not complete this authorization decision.');
        setBusy(false);
        return;
      }
      window.location.assign(data.redirect_url);
    } catch {
      setError('Could not complete this authorization decision. Please try again.');
      setBusy(false);
    }
  }

  const requestedScopes = String(details?.scope || '').split(' ').filter(Boolean);

  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20, background: 'radial-gradient(ellipse at top, #eaf1ff, transparent 55%), #f5f7fb', color: '#172033', fontFamily: "'DM Sans', sans-serif" }}>
      <section style={{ width: 'min(100%, 480px)', padding: 28, borderRadius: 26, background: 'rgba(255,255,255,.88)', border: '1px solid #fff', boxShadow: '0 18px 55px rgba(40,62,105,.12)' }}>
        <div style={{ width: 48, height: 48, display: 'grid', placeItems: 'center', borderRadius: 16, color: '#fff', background: 'linear-gradient(145deg,#8eb5ff,#527bdc)', fontSize: 22, fontWeight: 800 }}>S</div>
        <p style={{ margin: '22px 0 6px', color: '#6e8ed0', fontSize: 11, letterSpacing: 1.5, fontWeight: 800 }}>STUDYMATE AI</p>
        <h1 style={{ margin: '0 0 10px', fontSize: 25 }}>Connect your StudyMate account</h1>
        {loading ? <p>Checking your secure connection…</p> : null}
        {!loading && !signedIn && !error ? (
          <>
            <p>Sign in to StudyMate in another tab first. Then return here and check again to approve ChatGPT access.</p>
            <a href="/" target="_blank" rel="noreferrer" style={{ display: 'inline-block', padding: '12px 18px', borderRadius: 12, color: '#fff', background: '#4779df', textDecoration: 'none', fontWeight: 700 }}>Open StudyMate sign-in</a>
            <button onClick={() => window.location.reload()} style={{ display: 'block', marginTop: 14, padding: 10, border: 0, background: 'transparent', color: '#4779df', fontWeight: 700 }}>I have signed in — check again</button>
          </>
        ) : null}
        {!loading && details ? (
          <>
            <p><strong>{details.client?.name || 'ChatGPT'}</strong> is requesting permission to access information from your StudyMate account.</p>
            <div style={{ padding: 16, borderRadius: 14, background: '#f3f6fc', margin: '18px 0' }}>
              <strong>Requested permissions</strong>
              {requestedScopes.length ? <ul>{requestedScopes.map(scope => <li key={scope}>{scope}</li>)}</ul> : <p style={{ marginBottom: 0 }}>Read-only access to the StudyMate information listed below.</p>}
              <p style={{ marginBottom: 0, color: '#64748b', fontSize: 13 }}>Courses, assessments, exams, lecture materials and Master Notes. No uploads, edits or deletions.</p>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button disabled={busy} onClick={() => decide(false)} style={{ flex: 1, padding: 13, border: '1px solid #d9e1ee', borderRadius: 12, background: '#fff', color: '#475569', fontWeight: 700 }}>Deny</button>
              <button disabled={busy} onClick={() => decide(true)} style={{ flex: 1, padding: 13, border: 0, borderRadius: 12, background: '#4779df', color: '#fff', fontWeight: 700 }}>{busy ? 'Please wait…' : 'Approve access'}</button>
            </div>
          </>
        ) : null}
        {error ? <p role="alert" style={{ marginTop: 16, padding: 12, borderRadius: 12, background: '#fff1f1', color: '#a12b2b' }}>{error}</p> : null}
        <p style={{ marginTop: 22, color: '#8490a3', fontSize: 12 }}>You can disconnect this app later from your account’s authorized applications.</p>
      </section>
    </main>
  );
}
