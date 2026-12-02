# Part 2: Client scenarios

## 1. Customers see "Thank you" but some requests never reach staff

First I'd find out whether those requests were saved at all. I'd take a few customers who say they submitted, look
for their rows in the database or form tool, and check the automation's run history for that time.

If the row is missing, the form is showing "Thank you" without waiting for the save to succeed, so the error is
being swallowed. Common causes are a permission or RLS error, a database rule the input breaks, or a timeout. If the
row is there but staff never saw it, the problem is the notification: the email went to spam, the workflow failed,
or a filter skipped it.

The fix is to show "Thank you" only after the save is confirmed, show an error with the phone number otherwise, log
every failed save, and alert someone when a save or a notification fails. Then I'd send a test request end to end,
confirm staff got it, and pull the requests that fell through in the past weeks so staff can call those people back.

## 2. Ad leads dropped by half, website traffic looks the same

Traffic is the same, so people are still arriving and something between the page and the inbox changed. In order:

1. Submit the form myself, on a computer and on a phone, and see whether it arrives.
2. Check what changed this week: a site update, a form edit, a new required field, a captcha, or a renamed field that
   breaks the automation behind the form.
3. Compare the form's own submission count with what reached the CRM or inbox, to see whether the drop is in
   submissions or in delivery.
4. If submissions really dropped, look at the ads: a changed landing page URL or targeting, a different mix of paid
   and organic traffic, or a broken tracking pixel or conversion event.
5. Look for errors in the browser console and in the form handler's logs.

## 3. A daily 5 PM email of missed calls that were not called back

I'd pull the call log from the phone system's API every day at 5 PM in the store's time zone, keep the missed
inbound calls, and drop any number that got a call back or a later answered call that day. The email lists the time
and number of each one. I'd build it in n8n or a small scheduled script, whichever the client already runs.

To know it ran every single day, the email goes out even when nothing was missed ("No missed calls today"), so a
missing email means something broke. Every run is logged with its count, execution history stays on so we can look
back at any day, and if a run fails or the email doesn't go out, an alert comes to me.

## 4. Claude suggests turning off Row Level Security to fix a bug

I say no. Turning off RLS doesn't fix the bug, it removes the security and hides why it failed, and on a public
table it means anyone with the public key could read every row.

The real cause is usually a missing policy or grant for that role, a request running as anon instead of the
logged-in user, or an insert that asks for the row back without a read policy. I'd get the exact error, fix the
policy or grant for just that case, and test it as the real user through the API, not from the SQL editor, which
skips RLS.
