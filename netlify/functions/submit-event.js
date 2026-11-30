// Writes a new event into the Events table as Status: Pending.
// Nothing shows on the site until you change Status to Published in Airtable.

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const baseId = process.env.AIRTABLE_BASE_ID;
  const apiKey = process.env.AIRTABLE_API_KEY;
  const table = 'Events';

  if (!baseId || !apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Server is missing Airtable configuration.' })
    };
  }

  let data;
  try {
    data = JSON.parse(event.body || '{}');
  } catch (err) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid request body' }) };
  }

  // Bot checks: a hidden field real visitors never fill, and a form sent in under 3 seconds, are treated as bots.
  // Bots get a normal-looking success reply and nothing is saved.
  const elapsed = Number(data.elapsedMs);
  if (data.hp || !Number.isFinite(elapsed) || elapsed < 3000) {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true })
    };
  }

  const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

  const name = clean(data.eventName, 120);
  const date = clean(data.eventDate, 10);
  const location = clean(data.location, 200);
  const description = clean(data.description, 400);
  const rsvpLink = clean(data.rsvpLink, 500);
  const submittedBy = clean(data.submittedBy, 120);
  const email = clean(data.email, 200);

  const missing = [];
  if (!name) missing.push('eventName');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + 'T00:00:00'))) missing.push('eventDate');
  if (!location) missing.push('location');
  if (!description) missing.push('description');
  if (rsvpLink && !/^https?:\/\//i.test(rsvpLink)) missing.push('rsvpLink');
  if (!submittedBy) missing.push('submittedBy');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) missing.push('email');

  if (missing.length) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Missing or invalid fields', missing })
    };
  }

  const fields = {
    'Event Name': name,
    'Event Date': date,
    'Location': location,
    'Description': description,
    'Submitted By': submittedBy,
    'Contact Email': email,
    'Status': 'Pending'
  };
  if (rsvpLink) fields['RSVP Link'] = rsvpLink;

  try {
    const res = await fetch(`https://api.airtable.com/v0/${baseId}/${encodeURIComponent(table)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ fields, typecast: true })
    });
    const result = await res.json();

    if (!res.ok) {
      return { statusCode: res.status, body: JSON.stringify({ error: result }) };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify({ success: true, id: result.id })
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Failed to submit event', details: String(err) })
    };
  }
};
