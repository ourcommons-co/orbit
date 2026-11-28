# Idea: a retry queue for failed webhook deliveries

We deliver webhooks to customers' endpoints from the request handler that produces the event. When an endpoint
is down the delivery fails and the event is lost, and support gets a ticket. I want a background queue: failed
deliveries go into a table, a worker retries them every minute with exponential backoff up to a day, and a
dashboard shows the backlog per customer. The worker runs as a second process beside the web server, reading the
same database. Deliveries that succeed are deleted from the table. We should be able to run several workers when
the backlog is large.
