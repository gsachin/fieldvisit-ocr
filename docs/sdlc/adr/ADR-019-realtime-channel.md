# ADR-019 — Realtime Channel (WebSocket/SSE)

- **Status:** Proposed — ARB decision required
- **Date:** 2026-12-05
- **Owners:** Architect, Android lead, Platform/SRE
- **Related:** ADR-015 (gateway), ADR-017 (events); `09-microservices-architecture.md` §5.4; `08-microservices-dry-run-report.md` DR-05

## Context

The dashboard and Android app currently poll. Ticket status, approvals, notifications and material decisions should push to the client. The target architecture requires an authenticated realtime channel that scales horizontally and does not couple domain services to socket connections.

## Options

| Option | Pros | Cons |
|---|---|---|
| **Centrifugo (OSS) behind the gateway** | Proven WebSocket/SSE fan-out, JWT auth, channels, Redis presence, Kafka/Redis publish, horizontal scale | Extra component; Go binary to operate; channel policy must be defined |
| Custom FastAPI WebSocket service | Same language/stack; full control | Reimplements fan-out, presence, reconnect, backpressure; hard to scale |
| AWS API Gateway WebSocket + Lambda | Managed, no servers | Per-message cost, Lambda lifecycle, auth/authorizer complexity, cold starts |
| Ably/Pusher | Managed, mature | Cost, data residency/DPA, vendor lock-in |
| Server-Sent Events only | Simple, HTTP-friendly | One-way only; connection limits; no client→server channel control |

## Decision

Use **Centrifugo** as the realtime data plane, behind the gateway:
- Client authenticates at the gateway (OIDC/JWT), obtains a short-lived (60 s) Centrifugo connection token scoped to allowed channels.
- Channels: `user:{id}`, `role:{role}`, `ticket:{id}`, `centre:{id}`; authorization is server-side; clients cannot subscribe to arbitrary channels.
- Centrifugo consumes Kafka topics (ADR-017) and uses Redis for presence; no domain service holds sockets.
- WebSocket primary; **SSE fallback** for restricted networks; resume with `Last-Event-ID`/Centrifugo history (5 minutes).
- Slow consumers are disconnected with a backpressure signal; per-connection rate limits at the gateway.
- Horizontal scale: N Centrifugo replicas, Redis presence, Kafka consumer groups; no sticky sessions.

## Rationale

Realtime fan-out is a solved infrastructure problem; building it into FastAPI adds reconnect/backpressure/presence code that is not the product's differentiator. Centrifugo supports the exact auth/channel model and scales horizontally with Redis/Kafka.

## Consequences

- **Positive:** push updates, low client polling, horizontal scale, no socket logic in domain services.
- **Negative:** one more component/runbook; channel authorization must be tested; Redis is on the realtime path.
- **Security:** short-lived connection tokens, channel ACL, no PII in channel names, gateway rate limits.
- **Operations:** SLO (connect < 2 s, delivery p95 < 2 s), connection/queue alerts, canary upgrade.

## Rollout

1. Deploy Centrifugo in staging with Redis; connect one dashboard page.
2. Publish `ticket.status_changed` to a test channel; verify JWT/channel ACL.
3. Add Android WebSocket client with SSE fallback; test reconnect/resume.
4. Roll out ticket/notification channels; remove polling paths.
5. Load test 10k connections; document failure/fallback to polling.

## Acceptance

- [ ] Unauthenticated/unauthorized channel subscription is rejected.
- [ ] Ticket/notification push p95 < 2 s; reconnect/resume works.
- [ ] SSE fallback works on a restricted network.
- [ ] 10k connections at 2× target; no sticky sessions.
- [ ] Redis/Kafka failure degrades to polling with an operator alert.
