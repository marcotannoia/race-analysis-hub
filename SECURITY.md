# Security

## Supported version

The public APIs `/api/v1` and `/api/v2` are supported, currently at version
application `1.16.0`. Endpoints are anonymous, read-only, and subject to
validation, caching, and throttling. In `/api/v2` two routes accept writes, survey votes
and device registration: 30 writes every 15 minutes per address, bodies up to 4 kB, answers never cached.

- A vote is stored with a random code created by the app, without name, email or IP address. It is deleted when
  the next survey opens, or at any time by the participant.
- Device registration stores the Apple notification token, language, favourite drivers and topics. The token is
  deleted on request or when Apple reports that it has expired. The iPhone app does not use this route today.
- Both tables are in the private `app` schema, with row level security and no access for public roles.

The cache retains only
`2xx` responses; health checks and errors use `no-store`. Concurrent requests
for the same URL are merged to avoid duplicate queries on the database.
The request without a language parameter and the request with `?lingua=it` share the
same item; the parameters not provided remain separate and are always
validated. Clients can revalidate their cache with `ETag` and
`If-None-Match`, receiving `304` when the content has not changed.

The API doesn't use secrets because the data is public. CORS doesn't constitute
access control: protection against abuse remains entrusted to rate limits,
validation, shared cache and monitoring. When the static IP of the
backend, a dedicated limit can be added without reducing the
protection applied to public traffic.

## Reporting responsible

To report a vulnerability, write privately to
`marco.tannoia@gmail.com` indicating:

- endpoint or component affected;
- minimum steps to reproduce the problem;
- observed impact;
- any proposal for correction.

Do not put credentials, MongoDB strings, or other secrets in public issues.
Do not perform destructive testing or high traffic volumes on the service in
production.
