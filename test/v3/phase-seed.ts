/** One row in every table of migration 0056 for `me` (and the other captain), shared by the deletion and export tests. Needs v3.profiles, v3.scrims, v3.directory on. */
import { expect } from "vitest";
import { api, db, ownTeamPage, user, type U } from "./helpers";

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

export async function seedPhases(o: { w: { slug: string; eventId: string; owner: U }; me: U; other: U; mark: string; slug: string }) {
  const { w, me, other, mark } = o;
  const ok = (r: { status: number; text: string }, want = 200) => expect(r.status, r.text).toBe(want);
  const itemKey = `${w.slug}:alpha wolves`;
  // team pages: mine covers my captained team, shared publicly, with one entry hidden; theirs is public too
  const myTeam = await ownTeamPage(me.id, `${mark} Wolves`);
  ok(await api(`/v3/me/team-pages/${myTeam.id}/claims`, { token: me.token, body: { tournamentSlug: w.slug } }));
  ok(await api(`/v3/me/team-pages/${myTeam.id}/visibility`, { method: "PUT", token: me.token, body: { visibility: "public", consent: true } }));
  ok(await api(`/v3/me/team-pages/${myTeam.id}/hidden`, { method: "PUT", token: me.token, body: { itemKey, hidden: true } }));
  ok(await api("/v3/me/player-page/hidden", { method: "PUT", token: me.token, body: { itemKey, hidden: true } }));
  // player card (0081): page details and a card link
  ok(await api("/v3/me/player-page/details", { method: "PUT", token: me.token, body: { teamName: `${mark} Wolves`, achievements: [{ title: `${mark} cup winner`, year: 2026 }], hiddenFields: ["languages"] } }));
  ok(await api("/v3/me/player-page/card-link", { token: me.token, body: {} }));
  // builder C (0091): one private journal entry with my marker, one badge hidden (needs v3.journal and v3.achievements on)
  ok(await api("/v3/me/journal", { token: me.token, body: { playedOn: "2026-11-20", game: "bgmi", mode: "Squad", map: "Erangel", placement: 2, kills: 7, notes: `${mark} journal note` } }), 201);
  ok(await api("/v3/me/badges/hidden", { method: "PUT", token: me.token, body: { badge: "first_win", hidden: true } }));
  const theirTeam = await ownTeamPage(other.id, "Beta Hawks Page");
  ok(await api(`/v3/me/team-pages/${theirTeam.id}/visibility`, { method: "PUT", token: other.token, body: { visibility: "public", consent: true } }));
  // profile reports both ways
  ok(await api(`/v3/profiles/players/${o.slug}/report`, { token: other.token, body: { reason: "spam" } }), 202);
  ok(await api(`/v3/profiles/teams/${theirTeam.slug}/report`, { token: me.token, body: { reason: "spam" } }), 202);
  // scrims: my slot (the other captain asks to join), their slot (I hold an accepted seat), a block and a report from me
  const slot = (u: U, team: string, note: string, contact: string) => api("/v3/scrims", { token: u.token, body: { teamProfileId: team, game: "bgmi", startsAt: inHours(6), region: "india", skillNote: note, slots: 2, contact } });
  const mine = await slot(me, myTeam.id, `${mark} tier two squads`, `${mark}c`);
  ok(mine, 201);
  const theirs = await slot(other, theirTeam.id, "OTHERSLOT tier one", "otherslot#1");
  ok(theirs, 201);
  ok(await api(`/v3/scrims/${mine.json.id}/requests`, { token: other.token, body: { teamProfileId: theirTeam.id, contact: "otherreq#1", message: "OTHERREQUEST at nine" } }), 201);
  const req = await api(`/v3/scrims/${theirs.json.id}/requests`, { token: me.token, body: { teamProfileId: myTeam.id, contact: `${mark}r`, message: `${mark} we can play` } });
  ok(req, 201);
  ok(await api(`/v3/scrim-requests/${req.json.id}/respond`, { token: other.token, body: { decision: "accept" } }));
  ok(await api(`/v3/scrims/${theirs.json.id}/report`, { token: me.token, body: { reason: "spam" } }), 202);
  // scrim manager (0057): the other captain's request on my slot is confirmed (a numbered seat); on their full 1-seat scrim I wait, the confirmed third team
  // drops and I get the offer (a waitlist row and a notice); my recurring schedule makes its days
  const otherReq = (await api(`/v3/scrims/${mine.json.id}/requests`, { token: me.token })).json.items[0].id;
  ok(await api(`/v3/scrim-requests/${otherReq}/respond`, { token: me.token, body: { decision: "accept" } }));
  const third = await user("ThirdCaptain");
  const thirdTeam = await ownTeamPage(third.id, "Third Squad");
  const small = await api("/v3/scrims", { token: other.token, body: { teamProfileId: theirTeam.id, game: "bgmi", startsAt: inHours(7), region: "india", slots: 1, contact: "otherslot#2" } });
  ok(small, 201);
  const tq = await api(`/v3/scrims/${small.json.id}/requests`, { token: third.token, body: { teamProfileId: thirdTeam.id, contact: "third#1" } });
  ok(await api(`/v3/scrim-requests/${tq.json.id}/respond`, { token: other.token, body: { decision: "accept" } }));
  ok(await api(`/v3/scrims/${small.json.id}/waitlist`, { token: me.token, body: { teamProfileId: myTeam.id, contact: `${mark}w` } }), 201);
  ok(await api(`/v3/scrim-requests/${tq.json.id}/withdraw`, { token: third.token, body: {} }));
  ok(await api("/v3/scrim-schedules", { token: me.token, body: { teamProfileId: myTeam.id, game: "bgmi", timeOfDay: "23:59", daysAhead: 3, region: "india", slots: 2, contact: `${mark}s`, skillNote: `${mark} daily` } }), 201);
  ok(await api(`/v3/scrims/${theirs.json.id}/block`, { token: me.token, body: {} }));
  // the directory opt-in on the tournament (organiser setting, no personal data)
  ok(await api(`/v3/events/${w.eventId}/tournament/directory`, { method: "PUT", token: w.owner.token, body: { signupPublic: true } }));
  // builder B (migration 0090): an alert subscription with a rule and an emailed item, my listing's preferences, the contacts I shared on my
  // request, a block I made, and a report on a request to my listing. Inserted directly; the routes have their own tests.
  const t0 = Math.floor(Date.now() / 1000);
  const hex = () => crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await db.prepare("INSERT INTO alert_subscriptions (user_id, status, confirmed_at, unsub_hash, created_at, updated_at) VALUES (?1, 'active', ?2, ?3, ?2, ?2)").bind(me.id, t0, hex()).run();
  await db.prepare("INSERT INTO alert_rules (id, user_id, game, place, kind, created_at) VALUES (?1, ?2, 'bgmi', ?3, 'tournament', ?4)").bind(`ar${t0}${mark}`, me.id, `${mark}`.toLowerCase().slice(0, 40), t0).run();
  await db.prepare("INSERT INTO alert_sent_items (user_id, item_key, sent_at) VALUES (?1, ?2, ?3)").bind(me.id, `t:${mark}`, t0).run();
  const myListing = await db.prepare("SELECT id FROM lft_listings WHERE author_user_id = ?1 ORDER BY created_at LIMIT 1").bind(me.id).first<{ id: string }>();
  const myRequest = await db.prepare("SELECT id FROM lft_applications WHERE applicant_user_id = ?1 LIMIT 1").bind(me.id).first<{ id: string }>();
  const toMine = await db.prepare("SELECT a.id FROM lft_applications a JOIN lft_listings l ON l.id = a.listing_id WHERE l.author_user_id = ?1 LIMIT 1").bind(me.id).first<{ id: string }>();
  await db.prepare("INSERT INTO lft_listing_prefs (listing_id, languages, play_hours, contacts) VALUES (?1, '[\"hi\"]', '[\"night\"]', ?2)").bind(myListing!.id, JSON.stringify({ discord: `${mark}d` })).run();
  await db.prepare("INSERT INTO lft_application_contacts (application_id, contacts) VALUES (?1, ?2)").bind(myRequest!.id, JSON.stringify({ discord: `${mark}c` })).run();
  await db.prepare("INSERT INTO lft_blocks (id, blocker_user_id, blocked_user_id, label, created_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(`lb${t0}${mark}`, me.id, other.id, `${mark} blocked`, t0).run();
  await db.prepare("INSERT INTO lft_application_reports (id, application_id, reporter, reason_code, note, created_at) VALUES (?1, ?2, ?3, 'spam', ?4, ?5)").bind(`lr${t0}${mark}`, toMine!.id, `rep${mark}`, `${mark} report`, t0).run();
  return { myTeam, theirTeam, mySlot: mine.json.id as string, theirSlot: theirs.json.id as string, itemKey };
}
