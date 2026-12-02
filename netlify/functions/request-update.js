// Saves a listing change request into the "Update Requests" table as Status: New.
// Nothing changes on the site until you make the edit yourself in the Businesses table.
// Before changing anything, confirm the request by replying to the email or phone number
// already on file for that business (not just the one typed into this form).

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const baseId = process.env.AIRTABLE_BASE_ID;
  const apiKey = process.env.AIRTABLE_API_KEY;
  const table = 'Update Requests';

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

  const businessName = clean(data.businessName, 120);
  const yourName = clean(data.yourName, 120);
  const email = clean(data.email, 200);
  const phone = clean(data.phone, 40);
  const requestType = clean(data.requestType, 40);
  const details = clean(data.details, 1000);
  const authorized = data.authorized === true;

  const allowedTypes = ['Update my listing', 'Hide my listing for now', 'Remove my listing'];

  const missing = [];
  if (!businessName) missing.push('businessName');
  if (!yourName) missing.push('yourName');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) missing.push('email');
  if (!allowedTypes.includes(requestType)) missing.push('requestType');
  if (requestType === 'Update my listing' && !details) missing.push('details');
  if (!authorized) missing.push('authorized');

  if (missing.length) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Missing or invalid fields', missing })
    };
  }

  const fields = {
    'Business Name': businessName,
    'Requested By': yourName,
    'Contact Email': email,
    'Request Type': requestType,
    'Authorized': true,
    'Status': 'New'
  };
  if (phone) fields['Phone'] = phone;
  if (details) fields['Details'] = details;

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
      body: JSON.stringify({ error: 'Failed to submit request', details: String(err) })
    };
  }
};
