import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedWikimediaUrl,
  isAcceptableScenicPhotoUrl,
  normalizeWikimediaPhotoUrl,
  selectWikimediaSummaryPhoto,
  mergeCountryPhotoSlots,
} from './countryPhotoUtils';

describe('countryPhotoUtils pure logic', () => {
  it('enforces strict HTTPS upload.wikimedia.org allowlist to prevent SSRF', () => {
    assert.equal(
      isAllowedWikimediaUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Marrakech.jpg/800px-Marrakech.jpg'),
      true
    );
    assert.equal(isAllowedWikimediaUrl('http://upload.wikimedia.org/wikipedia/commons/a/a1/Test.jpg'), false);
    assert.equal(isAllowedWikimediaUrl('https://evil.example.com/wikipedia/commons/test.jpg'), false);
    assert.equal(isAllowedWikimediaUrl('https://upload.wikimedia.org.evil.com/wikipedia/commons/test.jpg'), false);
    assert.equal(isAllowedWikimediaUrl('http://127.0.0.1:3000/api/rates'), false);
  });

  it('rejects flags, maps, coats of arms, and SVGs while keeping scenic photos', () => {
    assert.equal(
      isAcceptableScenicPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Flag_of_Mexico.svg/800px-Flag_of_Mexico.svg.png'),
      false
    );
    assert.equal(
      isAcceptableScenicPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Morocco_orthographic.png/800px-Morocco_orthographic.png'),
      false
    );
    assert.equal(
      isAcceptableScenicPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/Coat_of_arms_of_Spain.png/600px-Coat_of_arms_of_Spain.png'),
      false
    );
    assert.equal(
      isAcceptableScenicPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Marrakech_Koutoubia_sunset.jpg/800px-Marrakech_Koutoubia_sunset.jpg'),
      true
    );
  });

  it('scales Wikimedia thumbnail URLs cleanly to target editorial width', () => {
    const scaled = normalizeWikimediaPhotoUrl(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Seoul_skyline.jpg/320px-Seoul_skyline.jpg',
      1280
    );
    assert.equal(
      scaled,
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Seoul_skyline.jpg/1280px-Seoul_skyline.jpg'
    );
  });

  it('prefers landscape scenic photos and skips narrow portraits from Wikipedia summaries', () => {
    const portraitOnly = selectWikimediaSummaryPhoto({
      thumbnail: {
        source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Tall_tower.jpg/300px-Tall_tower.jpg',
        width: 300,
        height: 600,
      },
    });
    assert.equal(portraitOnly, null);

    const landscape = selectWikimediaSummaryPhoto({
      thumbnail: {
        source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Acropolis_Athens.jpg/640px-Acropolis_Athens.jpg',
        width: 640,
        height: 420,
      },
    });
    assert.equal(
      landscape,
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Acropolis_Athens.jpg/1280px-Acropolis_Athens.jpg'
    );
  });

  it('merges bundled static slots over dynamic slots and fills missing slots from the same country', () => {
    const mergedPartial = mergeCountryPhotoSlots(
      { converter: '/static/rome.jpg' },
      { converter: '/dyn/rome.jpg', trip: '/dyn/tuscany.jpg' }
    );
    assert.deepEqual(mergedPartial, {
      converter: '/static/rome.jpg',
      trip: '/dyn/tuscany.jpg',
      tour: '/dyn/tuscany.jpg',
    });

    const mergedOfflineSingle = mergeCountryPhotoSlots({ converter: '/static/paris.jpg' }, null);
    assert.deepEqual(mergedOfflineSingle, {
      converter: '/static/paris.jpg',
      trip: '/static/paris.jpg',
      tour: '/static/paris.jpg',
    });

    assert.deepEqual(mergeCountryPhotoSlots(null, null), {});
  });
});
