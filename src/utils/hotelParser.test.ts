import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHotelPasteInput, buildHotelDirectionsUrl } from './hotelParser';

test('parseHotelPasteInput extracts place name and coordinates from Google Maps place URL', () => {
  const url =
    'https://www.google.com/maps/place/Hotel+Gracery+Shinjuku/@35.695125,139.701821,17z/data=!3m1!4b1!4m9!3d35.695125!4d139.701821';
  const parsed = parseHotelPasteInput(url, 'Tokio');
  assert.equal(parsed.name, 'Hotel Gracery Shinjuku');
  assert.equal(parsed.lat, 35.695125);
  assert.equal(parsed.lng, 139.701821);
  assert.equal(parsed.city, 'Tokio');
  assert.equal(parsed.mapsUrl, url);
});

test('parseHotelPasteInput extracts hotel name shared alongside a short Google Maps link', () => {
  const snippet = 'Shibuya Excel Hotel Tokyu https://maps.app.goo.gl/abc123XYZ';
  const parsed = parseHotelPasteInput(snippet, 'Tokio');
  assert.equal(parsed.name, 'Shibuya Excel Hotel Tokyu');
  assert.equal(parsed.mapsUrl, 'https://maps.app.goo.gl/abc123XYZ');
});

test('parseHotelPasteInput parses Spanish Booking confirmation text with address, phone, and check-in note', () => {
  const bookingText = `
    Hotel Gracery Shinjuku
    Dirección: 1-19-1 Kabukicho, Shinjuku-ku, Tokio
    Teléfono: +81 3-6833-1111
    Check-in: 14:00 · Habitación 1804
  `;
  const parsed = parseHotelPasteInput(bookingText, 'Tokio');
  assert.equal(parsed.name, 'Hotel Gracery Shinjuku');
  assert.equal(parsed.address, '1-19-1 Kabukicho, Shinjuku-ku, Tokio');
  assert.equal(parsed.phone, '+81 3-6833-1111');
  assert.match(parsed.notes || '', /14:00/);
});

test('parseHotelPasteInput parses plain comma-separated hotel and street snippet', () => {
  const parsed = parseHotelPasteInput('Hotel Nikko Osaka, 1-3-3 Nishi-Shinsaibashi, Chuo-ku', 'Osaka');
  assert.equal(parsed.name, 'Hotel Nikko Osaka');
  assert.equal(parsed.address, '1-3-3 Nishi-Shinsaibashi, Chuo-ku');
  assert.equal(parsed.city, 'Osaka');
});

test('buildHotelDirectionsUrl uses Google Maps coordinates when allowed and OSM when prohibited', () => {
  const hotel = {
    name: 'Hotel Gracery Shinjuku',
    address: '1-19-1 Kabukicho',
    city: 'Tokio',
    lat: 35.6951,
    lng: 139.7018,
  };
  assert.equal(
    buildHotelDirectionsUrl(hotel, true),
    'https://www.google.com/maps/dir/?api=1&destination=35.6951,139.7018'
  );
  assert.match(buildHotelDirectionsUrl(hotel, false), /^https:\/\/www\.openstreetmap\.org\/directions\?to=35\.6951,139\.7018/);
});
