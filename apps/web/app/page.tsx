"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

type BrowserSpeechResult = ArrayLike<{ transcript: string }>;
type BrowserSpeechEvent = Event & {
  results: ArrayLike<BrowserSpeechResult>;
};
type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechEvent) => void) | null;
  onerror: ((event: Event & { error: string }) => void) | null;
  start: () => void;
};

declare global {
  interface Window {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  }
}

const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

type Resident = {
  userId: string;
  societyId: string;
  displayName: string;
  role: "RESIDENT" | "SOCIETY_ADMIN" | "PLATFORM_ADMIN";
  membershipStatus: "PENDING" | "VERIFIED" | "REJECTED";
};

type Listing = {
  id: string;
  title: string;
  description: string;
  category: string;
  type: string;
  pricePaise: number;
  securityDepositPaise: number;
  ownerDisplayName: string;
  matchReasons: string[];
};

type Reservation = {
  id: string;
  listingId: string;
  borrowerId: string;
  ownerId: string;
  state: string;
  startAt: string;
  endAt: string;
};

type PendingMember = {
  id: string;
  displayName: string;
  createdAt: string;
};

async function api<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => undefined) as
      | { message?: string | string[]; reason?: string }
      | undefined;
    const message = Array.isArray(body?.message)
      ? body.message.join(", ")
      : body?.message ?? body?.reason ?? `Request failed (${response.status})`;
    throw new Error(message);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

function formatRupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function initialReservationWindow(): { startAt: string; endAt: string } {
  const start = new Date(Date.now() + 60 * 60 * 1000);
  const end = new Date(start.valueOf() + 60 * 60 * 1000);
  const toLocal = (date: Date) => {
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.valueOf() - offset).toISOString().slice(0, 16);
  };
  return { startAt: toLocal(start), endAt: toLocal(end) };
}

export default function Home() {
  const [resident, setResident] = useState<Resident | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [listings, setListings] = useState<Listing[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [pendingMembers, setPendingMembers] = useState<PendingMember[]>([]);
  const [message, setMessage] = useState("");
  const [assistantReply, setAssistantReply] = useState("");
  const [assistantResults, setAssistantResults] = useState<Listing[]>([]);
  const [speechLanguage, setSpeechLanguage] = useState("hi-IN");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    listingId: string;
    token: string;
    summary: string;
  } | null>(null);
  const [pendingListing, setPendingListing] = useState<{
    token: string;
    preview: Record<string, unknown>;
  } | null>(null);
  const [pendingRequest, setPendingRequest] = useState<{
    token: string;
    preview: Record<string, unknown>;
  } | null>(null);
  const [reservationWindow, setWindow] = useState(initialReservationWindow);

  const refresh = useCallback(async () => {
    const [available, history] = await Promise.all([
      api<Listing[]>("/listings"),
      api<Reservation[]>("/reservations"),
    ]);
    setListings(available);
    setReservations(history);
  }, []);

  async function refreshPendingMembers() {
    try {
      const pending = await api<PendingMember[]>("/society/memberships/pending");
      setPendingMembers(pending);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load membership requests.");
    }
  }

  const restoreSession = useCallback(async () => {
    try {
      const current = await api<{ user: Resident }>("/auth/me");
      setResident(current.user);
      if (current.user.membershipStatus === "VERIFIED") {
        await refresh();
        if (current.user.role === "SOCIETY_ADMIN" || current.user.role === "PLATFORM_ADMIN") {
          await refreshPendingMembers();
        }
      }
    } catch {
      setResident(null);
    }
  }, [refresh]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    const data = new FormData(event.currentTarget);
    const payload = Object.fromEntries(data.entries());
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const result = await api<{ user: Resident; message?: string }>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setResident(result.user);
      setNotice(
        result.message ??
          (result.user.membershipStatus === "VERIFIED"
            ? "Welcome back."
            : "Your membership is waiting for society admin verification."),
      );
      if (result.user.membershipStatus === "VERIFIED") {
        await refresh();
        if (result.user.role === "SOCIETY_ADMIN" || result.user.role === "PLATFORM_ADMIN") {
          await refreshPendingMembers();
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    setResident(null);
    setListings([]);
    setReservations([]);
    setPendingMembers([]);
    setNotice("You have signed out.");
  }

  async function verifyMember(membershipId: string) {
    setError("");
    try {
      await api(`/society/memberships/${membershipId}/verify`, {
        method: "PATCH",
      });
      setNotice("Society membership verified.");
      await refreshPendingMembers();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not verify membership.");
    }
  }

  async function createListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const data = new FormData(event.currentTarget);
    const values = Object.fromEntries(data.entries());
    const payload = {
      title: String(values.title ?? ""),
      category: String(values.category ?? ""),
      description: String(values.description ?? ""),
      type: String(values.type ?? "BORROW"),
      pricePaise: Math.round(Number(values.pricePaise ?? 0) * 100),
      securityDepositPaise: Math.round(
        Number(values.securityDepositPaise ?? 0) * 100,
      ),
    };
    setBusy(true);
    try {
      const prepared = await api<{
        confirmationToken: string;
        preview: Record<string, unknown>;
      }>("/listings/prepare", { method: "POST", body: JSON.stringify(payload) });
      setPendingListing({
        token: prepared.confirmationToken,
        preview: prepared.preview,
      });
      event.currentTarget.reset();
      setNotice("Review your listing draft below. It has not been published.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish listing.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmListing() {
    if (!pendingListing) return;
    setError("");
    setBusy(true);
    try {
      await api("/listings", {
        method: "POST",
        body: JSON.stringify({ confirmationToken: pendingListing.token }),
      });
      setPendingListing(null);
      setNotice("Your listing is now visible to verified residents in this society.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish listing.");
    } finally {
      setBusy(false);
    }
  }

  async function prepareRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const budget = Number(values.budget ?? 0);
    const neededBy = String(values.neededBy ?? "");
    const payload = {
      title: String(values.title ?? ""),
      category: String(values.category ?? ""),
      budgetPaise: Math.round(budget * 100),
      ...(neededBy ? { neededBy: new Date(neededBy).toISOString() } : {}),
    };
    try {
      const prepared = await api<{
        confirmationToken: string;
        preview: Record<string, unknown>;
      }>("/requests/prepare", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setPendingRequest({
        token: prepared.confirmationToken,
        preview: prepared.preview,
      });
      event.currentTarget.reset();
      setNotice("Review your request draft below. It has not been published.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare request.");
    }
  }

  async function confirmRequest() {
    if (!pendingRequest) return;
    setError("");
    setBusy(true);
    try {
      await api("/requests", {
        method: "POST",
        body: JSON.stringify({ confirmationToken: pendingRequest.token }),
      });
      setPendingRequest(null);
      setNotice("Your request has been shared with verified residents in your society.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish request.");
    } finally {
      setBusy(false);
    }
  }

  async function sendAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAssistantReply("");
    setAssistantResults([]);
    try {
      const result = await api<{
        reply: string;
        listings?: Listing[];
      }>("/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ message }),
      });
      setAssistantReply(result.reply);
      setAssistantResults(result.listings ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Assistant request failed.");
    }
  }

  function dictate() {
    const SpeechRecognition =
      window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Browser speech recognition is unavailable. You can still type.");
      return;
    }
    setError("");
    const recognition = new SpeechRecognition();
    recognition.lang = speechLanguage;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setMessage(transcript);
      }
    };
    recognition.onerror = (event) => {
      setError(`Browser speech recognition failed: ${event.error}`);
    };
    recognition.start();
  }

  function readReplyAloud() {
    if (!assistantReply || !("speechSynthesis" in window)) {
      setError("Browser text-to-speech is unavailable.");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(assistantReply);
    utterance.lang = speechLanguage;
    window.speechSynthesis.speak(utterance);
  }

  async function prepareReservation(listingId: string) {
    setError("");
    setNotice("");
    setPendingConfirmation(null);
    try {
      const result = await api<{
        confirmationToken: string;
        summary: string;
      }>("/reservations/prepare", {
        method: "POST",
        body: JSON.stringify({
          listingId,
          startAt: new Date(reservationWindow.startAt).toISOString(),
          endAt: new Date(reservationWindow.endAt).toISOString(),
        }),
      });
      setPendingConfirmation({
        listingId,
        token: result.confirmationToken,
        summary: result.summary,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare reservation.");
    }
  }

  async function confirmReservation() {
    if (!pendingConfirmation) return;
    setError("");
    setBusy(true);
    try {
      await api("/reservations", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          confirmationToken: pendingConfirmation.token,
        }),
      });
      setPendingConfirmation(null);
      setNotice("Reservation request submitted; the owner still needs to accept.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Reservation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function reservationAction(id: string, action: string) {
    setError("");
    setBusy(true);
    try {
      await api(`/reservations/${id}/${action}`, { method: "POST" });
      setNotice("Reservation updated.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Reservation update failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!resident) {
    return (
      <main className="shell flex min-h-screen items-center justify-center py-10">
        <section className="grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-[#e1e7dc] bg-white shadow-xl md:grid-cols-[1.05fr_.95fr]">
          <div className="flex flex-col justify-between bg-[#245c43] p-9 text-white md:p-12">
            <div className="eyebrow !text-[#d3ef9b]">My Padosi · Community exchange</div>
            <div className="my-12">
              <p className="mb-5 text-5xl">◌</p>
              <h1 className="max-w-md text-4xl font-semibold leading-tight md:text-5xl">
                Good things are closer than you think.
              </h1>
              <p className="mt-5 max-w-sm text-base leading-7 text-white/75">
                Borrow, share and discover useful things with verified neighbours.
              </p>
            </div>
            <p className="text-sm text-white/65">Before you buy it, ask your Padosi.</p>
          </div>
          <div className="p-8 md:p-12">
            <div className="eyebrow">Neighbourhood access</div>
            <h2 className="mt-3 text-3xl font-semibold">
              {mode === "login" ? "Welcome back" : "Join your society"}
            </h2>
            <p className="mt-2 text-sm text-[#64736a]">
              Membership is verified by a society administrator.
            </p>
            {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {notice && <p role="status" className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-900">{notice}</p>}
            <form className="mt-7 space-y-4" onSubmit={submitAuth}>
              {mode === "register" && (
                <label className="block text-sm font-semibold">
                  Your name
                  <input className="field mt-2" name="displayName" required minLength={1} maxLength={80} autoComplete="name" />
                </label>
              )}
              <label className="block text-sm font-semibold">
                Email
                <input className="field mt-2" name="email" type="email" required autoComplete="email" />
              </label>
              <label className="block text-sm font-semibold">
                Password
                <input className="field mt-2" name="password" type="password" required minLength={mode === "register" ? 12 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} />
              </label>
              {mode === "register" && (
                <label className="block text-sm font-semibold">
                  Society invitation code
                  <input className="field mt-2" name="inviteCode" required autoComplete="off" />
                </label>
              )}
              <button className="primary w-full" disabled={busy}>
                {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Request membership"}
              </button>
            </form>
            <button
              className="mt-5 text-sm font-semibold text-[#245c43]"
              onClick={() => {
                setError("");
                setMode(mode === "login" ? "register" : "login");
              }}
            >
              {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
            </button>
            <p className="mt-6 border-t border-[#e8ede7] pt-5 text-xs leading-5 text-[#64736a]">
              Local demo only. Create the society with <code>pnpm demo:seed</code>;
              the invite code is set by <code>DEMO_INVITE_CODE</code>.
            </p>
          </div>
        </section>
      </main>
    );
  }

  if (resident.membershipStatus !== "VERIFIED") {
    return (
      <main className="shell flex min-h-screen items-center justify-center py-10">
        <section className="card w-full max-w-xl p-8 md:p-12">
          <div className="eyebrow">Membership review</div>
          <h1 className="mt-3 text-3xl font-semibold">Thanks, {resident.displayName}.</h1>
          <p className="mt-4 leading-7 text-[#64736a]">
            Your society membership is <strong>{resident.membershipStatus.toLowerCase()}</strong>.
            Listings and resident data stay private until an administrator verifies your membership.
          </p>
          {notice && <p role="status" className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-900">{notice}</p>}
          {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <button className="secondary mt-6" onClick={logout}>Sign out</button>
        </section>
      </main>
    );
  }

  return (
    <main className="shell min-h-screen py-7 pb-16">
      <header className="flex items-center justify-between border-b border-[#dfe6dc] pb-5">
        <a href="#" className="flex items-center gap-3 text-xl font-bold tracking-tight">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#245c43] text-xl text-white">p</span>
          padosi<span className="text-[#8b9b8e]">.</span>
        </a>
        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <div className="text-sm font-bold">{resident.displayName}</div>
            <div className="text-xs text-[#64736a]">Verified society resident</div>
          </div>
          <button className="secondary !py-2" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="grid gap-6 py-9 lg:grid-cols-[1.35fr_.65fr]">
        <div className="rounded-[26px] bg-[#245c43] p-7 text-white md:p-10">
          <div className="eyebrow !text-[#d3ef9b]">Your neighbourhood, shared</div>
          <h1 className="mt-4 max-w-2xl text-4xl font-semibold leading-tight md:text-5xl">
            Less buying. More borrowing. Better neighbours.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-white/75">
            Find real items listed by verified residents in your society. No public addresses, no made-up inventory.
          </p>
          <div className="mt-7 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/10 px-3 py-2">● Society-only visibility</span>
            <span className="rounded-full bg-white/10 px-3 py-2">● Safe reservation windows</span>
          </div>
        </div>
        <section className="card p-6">
          <div className="eyebrow">Ask Padosi</div>
          <h2 className="mt-2 text-xl font-semibold">What do you need?</h2>
          <p className="mt-1 text-xs text-[#64736a]">Local deterministic text fallback — not a live AI model.</p>
          <form className="mt-4 space-y-3" onSubmit={sendAssistant}>
            <textarea className="field min-h-24 resize-y" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Mujhe kal scientific calculator chahiye…" maxLength={500} required />
            <div className="flex flex-wrap gap-2">
              <select className="field !w-auto flex-1" value={speechLanguage} onChange={(event) => setSpeechLanguage(event.target.value)} aria-label="Browser speech language">
                <option value="hi-IN">Hindi / Hinglish</option>
                <option value="en-IN">English (India)</option>
              </select>
              <button className="secondary" type="button" onClick={dictate}>Use browser speech</button>
            </div>
            <button className="primary w-full">Search my society</button>
          </form>
          {assistantReply && (
            <div className="mt-4 rounded-xl bg-[#f0f5e9] p-3">
              <p role="status" className="text-sm leading-6">{assistantReply}</p>
              <button className="mt-2 text-xs font-bold text-[#245c43]" type="button" onClick={readReplyAloud}>Read aloud (browser TTS)</button>
            </div>
          )}
          <p className="mt-3 text-[10px] leading-4 text-[#64736a]">
            Browser speech is a fallback and may use your browser&apos;s speech service. It is not LiveKit or live AI.
          </p>
        </section>
      </section>

      {(error || notice) && (
        <div className={`mb-5 rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-800" : "bg-green-50 text-green-900"}`} role={error ? "alert" : "status"}>
          {error || notice}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <section className="space-y-4">
          <section className="card flex flex-wrap items-end gap-3 p-4">
            <div className="mr-auto">
              <div className="eyebrow">Reservation window</div>
              <p className="mt-1 text-xs text-[#64736a]">Choose a time before requesting an item.</p>
            </div>
            <label className="text-xs font-semibold">
              From
              <input
                className="field mt-1 !w-auto"
                type="datetime-local"
                value={reservationWindow.startAt}
                onChange={(event) =>
                  setWindow((current) => ({ ...current, startAt: event.target.value }))
                }
              />
            </label>
            <label className="text-xs font-semibold">
              Until
              <input
                className="field mt-1 !w-auto"
                type="datetime-local"
                value={reservationWindow.endAt}
                onChange={(event) =>
                  setWindow((current) => ({ ...current, endAt: event.target.value }))
                }
              />
            </label>
          </section>
          <div className="flex items-end justify-between">
            <div>
              <div className="eyebrow">Live society inventory</div>
              <h2 className="mt-1 text-2xl font-semibold">Available nearby</h2>
            </div>
            <span className="text-sm text-[#64736a]">{listings.length} listings</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[...new Map([...assistantResults, ...listings].map((item) => [item.id, item])).values()].map((item) => (
              <article className="card p-5" key={item.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="rounded-full bg-[#edf4e5] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#245c43]">{item.category}</span>
                    <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
                  </div>
                  <span className="text-xl" aria-hidden="true">⌂</span>
                </div>
                <p className="mt-2 line-clamp-2 min-h-10 text-sm text-[#64736a]">{item.description || `${item.type.toLowerCase()} from a verified neighbour`}</p>
                <div className="mt-4 flex items-end justify-between border-t border-[#e8ede7] pt-3">
                  <div>
                    <p className="text-sm font-bold">{item.pricePaise ? `${formatRupees(item.pricePaise)} / day` : "Free to borrow"}</p>
                    <p className="mt-1 text-xs text-[#64736a]">Shared by {item.ownerDisplayName}</p>
                  </div>
                  <button className="secondary !px-3 !py-2 text-xs" onClick={() => void prepareReservation(item.id)}>Request</button>
                </div>
                {item.matchReasons?.length > 0 && (
                  <p className="mt-3 text-xs text-[#64736a]">{item.matchReasons.join(" · ")}</p>
                )}
              </article>
            ))}
            {listings.length === 0 && assistantResults.length === 0 && (
              <div className="card col-span-full p-8 text-center">
                <p className="text-lg font-semibold">No listings yet</p>
                <p className="mt-2 text-sm text-[#64736a]">Add the first useful thing to share in your society.</p>
              </div>
            )}
          </div>
          {pendingConfirmation && (
            <section className="card border-[#a5c78b] p-5">
              <div className="eyebrow">Confirm before requesting</div>
              <p className="mt-2 text-sm leading-6">{pendingConfirmation.summary}</p>
              <p className="mt-2 text-xs text-[#64736a]">The owner must accept. This does not confirm pickup or payment.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="primary" disabled={busy} onClick={() => void confirmReservation()}>I confirm this request</button>
                <button className="secondary" onClick={() => setPendingConfirmation(null)}>Cancel</button>
              </div>
            </section>
          )}
          {pendingListing && (
            <section className="card border-[#a5c78b] p-5">
              <div className="eyebrow">Review listing draft</div>
              <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs leading-5">{JSON.stringify(pendingListing.preview, null, 2)}</pre>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="primary" disabled={busy} onClick={() => void confirmListing()}>Confirm & publish</button>
                <button className="secondary" onClick={() => setPendingListing(null)}>Discard draft</button>
              </div>
            </section>
          )}
          {pendingRequest && (
            <section className="card border-[#a5c78b] p-5">
              <div className="eyebrow">Review request draft</div>
              <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs leading-5">{JSON.stringify(pendingRequest.preview, null, 2)}</pre>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="primary" disabled={busy} onClick={() => void confirmRequest()}>Confirm & share request</button>
                <button className="secondary" onClick={() => setPendingRequest(null)}>Discard draft</button>
              </div>
            </section>
          )}
        </section>

        <aside className="space-y-5">
          <section className="card p-5">
            <div className="eyebrow">Share with neighbours</div>
            <h2 className="mt-1 text-xl font-semibold">Post a listing</h2>
            <form className="mt-4 space-y-3" onSubmit={createListing}>
              <input className="field" name="title" placeholder="Scientific calculator" required minLength={3} maxLength={120} />
              <input className="field" name="category" placeholder="Category (e.g. Study)" required minLength={2} maxLength={50} />
              <textarea className="field min-h-20" name="description" placeholder="Condition, availability, helpful details" maxLength={2000} />
              <select className="field" name="type" defaultValue="BORROW">
                <option value="BORROW">Lend for free</option>
                <option value="RENT">Rent</option>
                <option value="SELL">Sell</option>
                <option value="GIVEAWAY">Give away</option>
                <option value="SERVICE">Offer a service</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input className="field" name="pricePaise" type="number" step="0.01" min="0" placeholder="Price ₹/day" defaultValue="0" />
                <input className="field" name="securityDepositPaise" type="number" step="0.01" min="0" placeholder="Deposit ₹" defaultValue="0" />
              </div>
              <button className="primary w-full" disabled={busy}>Publish listing</button>
            </form>
          </section>

          <section className="card p-5">
            <div className="eyebrow">Ask your society</div>
            <h2 className="mt-1 text-xl font-semibold">Post a request</h2>
            <form className="mt-4 space-y-3" onSubmit={prepareRequest}>
              <input className="field" name="title" placeholder="Need a scientific calculator tomorrow" required minLength={3} maxLength={120} />
              <input className="field" name="category" placeholder="Category (e.g. Study)" required minLength={2} maxLength={50} />
              <input className="field" name="budget" type="number" step="0.01" min="0" placeholder="Budget ₹" defaultValue="0" />
              <label className="block text-xs text-[#64736a]">
                Needed by (optional)
                <input className="field mt-1" name="neededBy" type="datetime-local" />
              </label>
              <button className="primary w-full" disabled={busy}>Prepare request</button>
            </form>
          </section>

          <section className="card p-5">
            <div className="eyebrow">Your exchanges</div>
            <h2 className="mt-1 text-xl font-semibold">Reservation activity</h2>
            {reservations.length === 0 ? (
              <p className="mt-3 text-sm text-[#64736a]">Your confirmed requests and exchanges will appear here.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {reservations.map((item) => (
                  <div className="rounded-xl bg-[#f4f6ef] p-3" key={item.id}>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#245c43]">{item.state.replaceAll("_", " ")}</p>
                    <p className="mt-1 break-all text-[10px] text-[#64736a]">{item.id}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.state === "REQUESTED" && item.ownerId === resident.userId && <button className="secondary !px-2 !py-1 text-xs" onClick={() => void reservationAction(item.id, "accept")}>Accept</button>}
                      {item.state === "ACCEPTED" && item.borrowerId === resident.userId && <button className="secondary !px-2 !py-1 text-xs" onClick={() => void reservationAction(item.id, "confirm")}>Confirm request</button>}
                      {item.state === "CONFIRMED" && <button className="secondary !px-2 !py-1 text-xs" onClick={() => void reservationAction(item.id, "schedule-pickup")}>Schedule pickup</button>}
                      {item.state === "PICKUP_SCHEDULED" && item.ownerId === resident.userId && <button className="secondary !px-2 !py-1 text-xs" onClick={() => void reservationAction(item.id, "verify-pickup")}>Verify pickup</button>}
                      {item.state === "ACTIVE" && item.borrowerId === resident.userId && <button className="secondary !px-2 !py-1 text-xs" onClick={() => void reservationAction(item.id, "request-return")}>Request return</button>}
                      {item.state === "RETURN_REQUESTED" && item.ownerId === resident.userId && <button className="secondary !px-2 !py-1 text-xs" onClick={() => void reservationAction(item.id, "confirm-return")}>Confirm return</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
      {(resident.role === "SOCIETY_ADMIN" || resident.role === "PLATFORM_ADMIN") && (
        <section className="card mt-6 p-5">
          <div className="eyebrow">Admin · Resident verification</div>
          <h2 className="mt-1 text-xl font-semibold">Pending membership requests</h2>
          {pendingMembers.length === 0 ? (
            <p className="mt-3 text-sm text-[#64736a]">No pending memberships.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#e8ede7]">
              {pendingMembers.map((member) => (
                <li className="flex items-center justify-between gap-3 py-3" key={member.id}>
                  <span className="text-sm font-semibold">{member.displayName}</span>
                  <button className="secondary !py-2 text-xs" onClick={() => void verifyMember(member.id)}>Verify resident</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <footer className="mt-10 border-t border-[#dfe6dc] pt-5 text-xs text-[#64736a]">
        Padosi demo · Society-scoped inventory · No exact home addresses displayed · Text assistant is deterministic, not AI
      </footer>
    </main>
  );
}
