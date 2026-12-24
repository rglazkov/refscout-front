Starting a job, progress, cancellation, recovery after a reload, and running a
finished check again for what it left open.

A finished check that runs again keeps its result: `rerun.ts` holds the standing
result under the poll until the new one has arrived, and `use-recheck.ts` sends
the request. Each attempt has a body of its own, so the attempt is part of the
key a body is asked for and stored under.

A job that comes back from storage is shown at once and asked about once, even
when it had finished: a run whose answer never reached the browser is known only
to the server.
