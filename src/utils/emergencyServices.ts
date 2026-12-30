import { CountryEmergencyInfo } from '../data/countries';

export interface GroupedEmergencyService {
  number: string;
  title: string;
  kind: 'medical' | 'police' | 'fire' | 'all';
}

/**
 * Groups identical emergency numbers so countries like Spain (112 for all)
 * or Japan (119 for ambulance + fire, 110 for police) never show redundant cards.
 */
export function groupEmergencyServices(
  emergency: CountryEmergencyInfo
): GroupedEmergencyService[] {
  const amb = emergency.ambulance.trim();
  const pol = emergency.police.trim();
  const fir = emergency.fire.trim();

  if (amb === pol && amb === fir) {
    return [
      {
        number: amb,
        title: 'Emergencias (Ambulancia, Policía y Bomberos)',
        kind: 'all',
      },
    ];
  }

  if (amb === fir) {
    return [
      { number: amb, title: 'Ambulancia y Bomberos', kind: 'medical' },
      { number: pol, title: 'Policía', kind: 'police' },
    ];
  }

  if (pol === fir) {
    return [
      { number: amb, title: 'Ambulancia', kind: 'medical' },
      { number: pol, title: 'Policía y Bomberos', kind: 'police' },
    ];
  }

  if (amb === pol) {
    return [
      { number: amb, title: 'Ambulancia y Policía', kind: 'medical' },
      { number: fir, title: 'Bomberos', kind: 'fire' },
    ];
  }

  return [
    { number: amb, title: 'Ambulancia', kind: 'medical' },
    { number: pol, title: 'Policía', kind: 'police' },
    { number: fir, title: 'Bomberos', kind: 'fire' },
  ];
}
