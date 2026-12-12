import { isoToEthiopic } from '../utils/ethiopianCalendar';

export interface KebeleEntry {
  id: string;
  am: string;
  en: string;
}

export interface WoredaEntry {
  id: string;
  am: string;
  en: string;
  kebeles: KebeleEntry[];
}

export interface ZoneEntry {
  id: string;
  am: string;
  en: string;
  woredas: WoredaEntry[];
}

export interface RegionEntry {
  id: string;
  am: string;
  en: string;
  zones: ZoneEntry[];
}

export const ETHIOPIA_ADMIN_DIVISIONS: RegionEntry[] = [
  {
    id: 'reg-addis',
    am: 'አዲስ አበባ ከተማ አስተዳደር',
    en: 'Addis Ababa City Administration',
    zones: [
      {
        id: 'zn-bole',
        am: 'ቦሌ ክፍለ ከተማ',
        en: 'Bole Sub-City',
        woredas: [
          {
            id: 'wr-bole-01',
            am: 'ወረዳ 01',
            en: 'Woreda 01',
            kebeles: [
              { id: 'kb-bole-01-01', am: 'ቀበሌ 01 (ቦሌ ሚካኤል)', en: 'Kebele 01 (Bole Michael)' },
              { id: 'kb-bole-01-02', am: 'ቀበሌ 02 (ሩዋንዳ)', en: 'Kebele 02 (Rwanda)' },
              { id: 'kb-bole-01-03', am: 'ቀበሌ 03 (መድኃኔዓለም)', en: 'Kebele 03 (Medhanialem)' },
            ],
          },
          {
            id: 'wr-bole-03',
            am: 'ወረዳ 03',
            en: 'Woreda 03',
            kebeles: [
              { id: 'kb-bole-03-01', am: 'ቀበሌ 04 (አትላስ)', en: 'Kebele 04 (Atlas)' },
              { id: 'kb-bole-03-02', am: 'ቀበሌ 05 (ገርጂ)', en: 'Kebele 05 (Gerji)' },
            ],
          },
          {
            id: 'wr-bole-05',
            am: 'ወረዳ 05',
            en: 'Woreda 05',
            kebeles: [
              { id: 'kb-bole-05-01', am: 'ቀበሌ 06 (ቦሌ አራብሳ)', en: 'Kebele 06 (Bole Arabsa)' },
              { id: 'kb-bole-05-02', am: 'ቀበሌ 07 (ሳሚት)', en: 'Kebele 07 (Summit)' },
            ],
          },
        ],
      },
      {
        id: 'zn-yeka',
        am: 'የካ ክፍለ ከተማ',
        en: 'Yeka Sub-City',
        woredas: [
          {
            id: 'wr-yeka-01',
            am: 'ወረዳ 01',
            en: 'Woreda 01',
            kebeles: [
              { id: 'kb-yeka-01-01', am: 'ቀበሌ 01 (ፈረንሳይ)', en: 'Kebele 01 (Ferensay)' },
              { id: 'kb-yeka-01-02', am: 'ቀበሌ 02 (ቀበና)', en: 'Kebele 02 (Kebena)' },
            ],
          },
          {
            id: 'wr-yeka-08',
            am: 'ወረዳ 08',
            en: 'Woreda 08',
            kebeles: [
              { id: 'kb-yeka-08-01', am: 'ቀበሌ 08 (መገናኛ)', en: 'Kebele 08 (Megenagna)' },
              { id: 'kb-yeka-08-02', am: 'ቀበሌ 09 (ላምበረት)', en: 'Kebele 09 (Lamberet)' },
            ],
          },
          {
            id: 'wr-yeka-12',
            am: 'ወረዳ 12',
            en: 'Woreda 12',
            kebeles: [
              { id: 'kb-yeka-12-01', am: 'ቀበሌ 12 (ኮተቤ)', en: 'Kebele 12 (Kotebe)' },
              { id: 'kb-yeka-12-02', am: 'ቀበሌ 13 (ካራ)', en: 'Kebele 13 (Kara)' },
            ],
          },
        ],
      },
      {
        id: 'zn-kirkos',
        am: 'ቂርቆስ ክፍለ ከተማ',
        en: 'Kirkos Sub-City',
        woredas: [
          {
            id: 'wr-kirkos-02',
            am: 'ወረዳ 02',
            en: 'Woreda 02',
            kebeles: [
              { id: 'kb-kirkos-02-01', am: 'ቀበሌ 01 (ላንቻ)', en: 'Kebele 01 (Lancha)' },
              { id: 'kb-kirkos-02-02', am: 'ቀበሌ 02 (መስቀል ፍላወር)', en: 'Kebele 02 (Meskel Flower)' },
            ],
          },
          {
            id: 'wr-kirkos-09',
            am: 'ወረዳ 09',
            en: 'Woreda 09',
            kebeles: [
              { id: 'kb-kirkos-09-01', am: 'ቀበሌ 09 (ካዛንችስ)', en: 'Kebele 09 (Kazanchis)' },
              { id: 'kb-kirkos-09-02', am: 'ቀበሌ 10 (ኡራኤል)', en: 'Kebele 10 (Urael)' },
            ],
          },
        ],
      },
      {
        id: 'zn-kolfe',
        am: 'ኮልፌ ቀራኒዮ ክፍለ ከተማ',
        en: 'Kolfe Keranio Sub-City',
        woredas: [
          {
            id: 'wr-kolfe-01',
            am: 'ወረዳ 01',
            en: 'Woreda 01',
            kebeles: [
              { id: 'kb-kolfe-01-01', am: 'ቀበሌ 01 (ዘነበወርቅ)', en: 'Kebele 01 (Zenebework)' },
              { id: 'kb-kolfe-01-02', am: 'ቀበሌ 02 (ቤቴል)', en: 'Kebele 02 (Bethel)' },
            ],
          },
          {
            id: 'wr-kolfe-06',
            am: 'ወረዳ 06',
            en: 'Woreda 06',
            kebeles: [
              { id: 'kb-kolfe-06-01', am: 'ቀበሌ 06 (ቶር ሃይሎች)', en: 'Kebele 06 (Tor Hailoch)' },
              { id: 'kb-kolfe-06-02', am: 'ቀበሌ 07 (አየር ጤና)', en: 'Kebele 07 (Ayer Tena)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-oromia',
    am: 'ኦሮሚያ ክልል',
    en: 'Oromia Region',
    zones: [
      {
        id: 'zn-east-shewa',
        am: 'ምስራቅ ሸዋ ዞን',
        en: 'East Shewa Zone',
        woredas: [
          {
            id: 'wr-adama',
            am: 'አዳማ ወረዳ',
            en: 'Adama Woreda',
            kebeles: [
              { id: 'kb-adama-01', am: 'ቀበሌ 01 (ቦኩ)', en: 'Kebele 01 (Boku)' },
              { id: 'kb-adama-04', am: 'ቀበሌ 04 (ዳቤ)', en: 'Kebele 04 (Dabe)' },
              { id: 'kb-adama-09', am: 'ቀበሌ 09 (ሉጎ)', en: 'Kebele 09 (Lugo)' },
            ],
          },
          {
            id: 'wr-bishoftu',
            am: 'ቢሾፍቱ (አደአ) ወረዳ',
            en: 'Bishoftu (Adaa) Woreda',
            kebeles: [
              { id: 'kb-bish-01', am: 'ቀበሌ 01 (በብጋያ)', en: 'Kebele 01 (Babogaya)' },
              { id: 'kb-bish-02', am: 'ቀበሌ 02 (ካጂማ)', en: 'Kebele 02 (Kajima)' },
              { id: 'kb-bish-03', am: 'ቀበሌ 03 (ቁርቁራ)', en: 'Kebele 03 (Kurkura)' },
            ],
          },
          {
            id: 'wr-lume',
            am: 'ሉሜ (ሞጆ) ወረዳ',
            en: 'Lume (Mojo) Woreda',
            kebeles: [
              { id: 'kb-lume-01', am: 'ቀበሌ 01 (ሞጆ)', en: 'Kebele 01 (Mojo)' },
              { id: 'kb-lume-02', am: 'ቀበሌ 02 (ቆቃ)', en: 'Kebele 02 (Koka)' },
            ],
          },
        ],
      },
      {
        id: 'zn-west-shewa',
        am: 'ምዕራብ ሸዋ ዞን',
        en: 'West Shewa Zone',
        woredas: [
          {
            id: 'wr-ambo',
            am: 'አምቦ ወረዳ',
            en: 'Ambo Woreda',
            kebeles: [
              { id: 'kb-ambo-01', am: 'ቀበሌ 01 (አምቦ)', en: 'Kebele 01 (Ambo)' },
              { id: 'kb-ambo-02', am: 'ቀበሌ 02 (አዋሮ)', en: 'Kebele 02 (Awaro)' },
              { id: 'kb-ambo-03', am: 'ቀበሌ 03 (ጎሮ ሶሌ)', en: 'Kebele 03 (Goro Sole)' },
            ],
          },
          {
            id: 'wr-holeta',
            am: 'ሆለታ (ወልመራ) ወረዳ',
            en: 'Holeta (Walmara) Woreda',
            kebeles: [
              { id: 'kb-hol-01', am: 'ቀበሌ 01 (ሆለታ)', en: 'Kebele 01 (Holeta)' },
              { id: 'kb-hol-02', am: 'ቀበሌ 02 (ገልገላ)', en: 'Kebele 02 (Gelgela)' },
            ],
          },
          {
            id: 'wr-ginchi',
            am: 'ጊንጪ (ደንዲ) ወረዳ',
            en: 'Ginchi (Dendi) Woreda',
            kebeles: [
              { id: 'kb-gin-01', am: 'ቀበሌ 01 (ጊንጪ)', en: 'Kebele 01 (Ginchi)' },
              { id: 'kb-gin-02', am: 'ቀበሌ 02 (ጭልሞ)', en: 'Kebele 02 (Chilimo)' },
            ],
          },
        ],
      },
      {
        id: 'zn-jimma',
        am: 'ጅማ ዞን',
        en: 'Jimma Zone',
        woredas: [
          {
            id: 'wr-jimma-town',
            am: 'ጅማ ከተማ ወረዳ',
            en: 'Jimma Town Woreda',
            kebeles: [
              { id: 'kb-jim-01', am: 'ቀበሌ 01 (መንቲና)', en: 'Kebele 01 (Mentina)' },
              { id: 'kb-jim-02', am: 'ቀበሌ 02 (ቦሳ አዲስ)', en: 'Kebele 02 (Bosa Addis)' },
              { id: 'kb-jim-03', am: 'ቀበሌ 03 (ጀርመን ሰፈር)', en: 'Kebele 03 (Hermata)' },
            ],
          },
          {
            id: 'wr-seka',
            am: 'ሰቃ ጨቆርሳ ወረዳ',
            en: 'Seka Chekorsa Woreda',
            kebeles: [
              { id: 'kb-seka-01', am: 'ቀበሌ 01 (ሰቃ)', en: 'Kebele 01 (Seka)' },
              { id: 'kb-seka-02', am: 'ቀበሌ 02 (ኡላጋ)', en: 'Kebele 02 (Ulaga)' },
            ],
          },
        ],
      },
      {
        id: 'zn-east-wollega',
        am: 'ምስራቅ ወለጋ ዞን',
        en: 'East Wollega Zone',
        woredas: [
          {
            id: 'wr-nekemte',
            am: 'ነቀምቴ ወረዳ',
            en: 'Nekemte Woreda',
            kebeles: [
              { id: 'kb-nek-01', am: 'ቀበሌ 01 (ባካ ጃማ)', en: 'Kebele 01 (Baka Jama)' },
              { id: 'kb-nek-02', am: 'ቀበሌ 02 (ካሶ)', en: 'Kebele 02 (Kaso)' },
            ],
          },
          {
            id: 'wr-guto-gida',
            am: 'ጉቶ ጊዳ ወረዳ',
            en: 'Guto Gida Woreda',
            kebeles: [
              { id: 'kb-guto-01', am: 'ቀበሌ 01 (ኡኬ)', en: 'Kebele 01 (Uke)' },
              { id: 'kb-guto-02', am: 'ቀበሌ 02 (ሉጎ)', en: 'Kebele 02 (Lugo)' },
            ],
          },
        ],
      },
      {
        id: 'zn-arsi',
        am: 'አርሲ ዞን',
        en: 'Arsi Zone',
        woredas: [
          {
            id: 'wr-asella',
            am: 'አሰላ ወረዳ',
            en: 'Asella Woreda',
            kebeles: [
              { id: 'kb-ase-01', am: 'ቀበሌ 01 (ኮምቦልቻ)', en: 'Kebele 01 (Kombolcha)' },
              { id: 'kb-ase-02', am: 'ቀበሌ 02 (ሃንኩ)', en: 'Kebele 02 (Hanku)' },
            ],
          },
          {
            id: 'wr-bekoji',
            am: 'በቆጂ (ሊሙና ቢልቢሎ) ወረዳ',
            en: 'Bekoji (Limu Bilbilo) Woreda',
            kebeles: [
              { id: 'kb-bek-01', am: 'ቀበሌ 01 (በቆጂ)', en: 'Kebele 01 (Bekoji)' },
              { id: 'kb-bek-02', am: 'ቀበሌ 02 (ላሙ)', en: 'Kebele 02 (Lemu)' },
            ],
          },
        ],
      },
      {
        id: 'zn-bale',
        am: 'ባሌ ዞን',
        en: 'Bale Zone',
        woredas: [
          {
            id: 'wr-robe',
            am: 'ሮቤ ወረዳ',
            en: 'Robe Woreda',
            kebeles: [
              { id: 'kb-robe-01', am: 'ቀበሌ 01 (በካ)', en: 'Kebele 01 (Baka)' },
              { id: 'kb-robe-02', am: 'ቀበሌ 02 (ሻላ)', en: 'Kebele 02 (Shala)' },
            ],
          },
          {
            id: 'wr-goba',
            am: 'ጎባ ወረዳ',
            en: 'Goba Woreda',
            kebeles: [
              { id: 'kb-goba-01', am: 'ቀበሌ 01 (ጎባ)', en: 'Kebele 01 (Goba)' },
              { id: 'kb-goba-02', am: 'ቀበሌ 02 (ሲናና)', en: 'Kebele 02 (Sinana)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-amhara',
    am: 'አማራ ክልል',
    en: 'Amhara Region',
    zones: [
      {
        id: 'zn-west-gojjam',
        am: 'ምዕራብ ጎጃም ዞን',
        en: 'West Gojjam Zone',
        woredas: [
          {
            id: 'wr-bahir-dar',
            am: 'ባህር ዳር ዙሪያ ወረዳ',
            en: 'Bahir Dar Zuria Woreda',
            kebeles: [
              { id: 'kb-bdr-01', am: 'ቀበሌ 01 (መሸንቲ)', en: 'Kebele 01 (Meshenti)' },
              { id: 'kb-bdr-02', am: 'ቀበሌ 02 (ዘጌ)', en: 'Kebele 02 (Zegie)' },
              { id: 'kb-bdr-03', am: 'ቀበሌ 04 (ግንቦት 20)', en: 'Kebele 04 (Ginbot 20)' },
            ],
          },
          {
            id: 'wr-finote',
            am: 'ፍኖተ ሰላም ወረዳ',
            en: 'Finote Selam Woreda',
            kebeles: [
              { id: 'kb-fin-01', am: 'ቀበሌ 01 (ፍኖተ ሰላም)', en: 'Kebele 01 (Finote Selam)' },
              { id: 'kb-fin-02', am: 'ቀበሌ 02 (ባካ)', en: 'Kebele 02 (Baka)' },
            ],
          },
          {
            id: 'wr-bure',
            am: 'ቡሬ ወረዳ',
            en: 'Bure Woreda',
            kebeles: [
              { id: 'kb-bure-01', am: 'ቀበሌ 01 (ቡሬ)', en: 'Kebele 01 (Bure)' },
              { id: 'kb-bure-02', am: 'ቀበሌ 02 (ኩች)', en: 'Kebele 02 (Kuch)' },
            ],
          },
        ],
      },
      {
        id: 'zn-south-wollo',
        am: 'ደቡብ ወሎ ዞን',
        en: 'South Wollo Zone',
        woredas: [
          {
            id: 'wr-dessie',
            am: 'ደሴ ዙሪያ ወረዳ',
            en: 'Dessie Zuria Woreda',
            kebeles: [
              { id: 'kb-des-01', am: 'ቀበሌ 01 (ጢጣ)', en: 'Kebele 01 (Tita)' },
              { id: 'kb-des-02', am: 'ቀበሌ 02 (ገርባ)', en: 'Kebele 02 (Gerba)' },
              { id: 'kb-des-03', am: 'ቀበሌ 03 (ቦሩ ሜዳ)', en: 'Kebele 03 (Boru Meda)' },
            ],
          },
          {
            id: 'wr-kombolcha',
            am: 'ኮምቦልቻ ወረዳ',
            en: 'Kombolcha Woreda',
            kebeles: [
              { id: 'kb-kmb-01', am: 'ቀበሌ 01 (ኮምቦልቻ)', en: 'Kebele 01 (Kombolcha)' },
              { id: 'kb-kmb-02', am: 'ቀበሌ 02 (ቢራሮ)', en: 'Kebele 02 (Biraro)' },
            ],
          },
          {
            id: 'wr-hayk',
            am: 'ተሁለደሬ (ሀይቅ) ወረዳ',
            en: 'Tehuledere (Hayk) Woreda',
            kebeles: [
              { id: 'kb-hay-01', am: 'ቀበሌ 01 (ሀይቅ)', en: 'Kebele 01 (Hayk)' },
              { id: 'kb-hay-02', am: 'ቀበሌ 02 (ሎጎ)', en: 'Kebele 02 (Logo)' },
            ],
          },
        ],
      },
      {
        id: 'zn-north-gondar',
        am: 'ሰሜን ጎንደር ዞን',
        en: 'North Gondar Zone',
        woredas: [
          {
            id: 'wr-debark',
            am: 'ደባርቅ ወረዳ',
            en: 'Debark Woreda',
            kebeles: [
              { id: 'kb-deb-01', am: 'ቀበሌ 01 (ደባርቅ)', en: 'Kebele 01 (Debark)' },
              { id: 'kb-deb-02', am: 'ቀበሌ 02 (ሚሊግብሳ)', en: 'Kebele 02 (Miligibsa)' },
            ],
          },
          {
            id: 'wr-dabat',
            am: 'ዳባት ወረዳ',
            en: 'Dabat Woreda',
            kebeles: [
              { id: 'kb-dab-01', am: 'ቀበሌ 01 (ዳባት)', en: 'Kebele 01 (Dabat)' },
              { id: 'kb-dab-02', am: 'ቀበሌ 02 (ወቅን)', en: 'Kebele 02 (Wekin)' },
            ],
          },
        ],
      },
      {
        id: 'zn-south-gondar',
        am: 'ደቡብ ጎንደር ዞን',
        en: 'South Gondar Zone',
        woredas: [
          {
            id: 'wr-debre-tabor',
            am: 'ደብረ ታቦር ወረዳ',
            en: 'Debre Tabor Woreda',
            kebeles: [
              { id: 'kb-dtb-01', am: 'ቀበሌ 01 (ደብረ ታቦር)', en: 'Kebele 01 (Debre Tabor)' },
              { id: 'kb-dtb-02', am: 'ቀበሌ 02 (ፋርጣ)', en: 'Kebele 02 (Farta)' },
            ],
          },
          {
            id: 'wr-fogera',
            am: 'ፎገራ (ወረታ) ወረዳ',
            en: 'Fogera (Woreta) Woreda',
            kebeles: [
              { id: 'kb-fog-01', am: 'ቀበሌ 01 (ወረታ)', en: 'Kebele 01 (Woreta)' },
              { id: 'kb-fog-02', am: 'ቀበሌ 02 (ቁሃር)', en: 'Kebele 02 (Kuhar)' },
            ],
          },
        ],
      },
      {
        id: 'zn-north-shewa-am',
        am: 'ሰሜን ሸዋ ዞን',
        en: 'North Shewa Zone',
        woredas: [
          {
            id: 'wr-debre-birhan',
            am: 'ደብረ ብርሃን ወረዳ',
            en: 'Debre Birhan Woreda',
            kebeles: [
              { id: 'kb-dbr-01', am: 'ቀበሌ 01 (ባሶ)', en: 'Kebele 01 (Baso)' },
              { id: 'kb-dbr-02', am: 'ቀበሌ 02 (ተባሴ)', en: 'Kebele 02 (Tebase)' },
            ],
          },
          {
            id: 'wr-shewarobit',
            am: 'ሸዋሮቢት ወረዳ',
            en: 'Shewa Robit Woreda',
            kebeles: [
              { id: 'kb-shr-01', am: 'ቀበሌ 01 (ሸዋሮቢት)', en: 'Kebele 01 (Shewa Robit)' },
              { id: 'kb-shr-02', am: 'ቀበሌ 02 (የወሎ)', en: 'Kebele 02 (Yewollo)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-tigray',
    am: 'ትግራይ ክልል',
    en: 'Tigray Region',
    zones: [
      {
        id: 'zn-mekelle',
        am: 'መቐለ ልዩ ዞን',
        en: 'Mekelle Special Zone',
        woredas: [
          {
            id: 'wr-hawelti',
            am: 'ሓወልቲ ወረዳ',
            en: 'Hawelti Woreda',
            kebeles: [
              { id: 'kb-haw-01', am: 'ቀበሌ 01 (ሓወልቲ)', en: 'Kebele 01 (Hawelti)' },
              { id: 'kb-haw-02', am: 'ቀበሌ 02 (አዲ ሹምዱሑን)', en: 'Kebele 02 (Adi Shumdichun)' },
            ],
          },
          {
            id: 'wr-adi-haki',
            am: 'ዓዲ ሓቂ ወረዳ',
            en: 'Adi Haki Woreda',
            kebeles: [
              { id: 'kb-adi-01', am: 'ቀበሌ 01 (ዓዲ ሓቂ)', en: 'Kebele 01 (Adi Haki)' },
              { id: 'kb-adi-02', am: 'ቀበሌ 02 (ላጪ)', en: 'Kebele 02 (Lachi)' },
            ],
          },
        ],
      },
      {
        id: 'zn-nw-tigray',
        am: 'ሰሜን ምዕራብ ዞን',
        en: 'North Western Zone',
        woredas: [
          {
            id: 'wr-shire',
            am: 'ሽሬ (እንዳ ስላሴ) ወረዳ',
            en: 'Shire (Inda Selassie) Woreda',
            kebeles: [
              { id: 'kb-shi-01', am: 'ቀበሌ 01 (ሽሬ)', en: 'Kebele 01 (Shire)' },
              { id: 'kb-shi-02', am: 'ቀበሌ 02 (ማይ አድራሻ)', en: 'Kebele 02 (May Adrasha)' },
            ],
          },
          {
            id: 'wr-tahtay-koraro',
            am: 'ታሕታይ ቆራሮ ወረዳ',
            en: 'Tahtay Koraro Woreda',
            kebeles: [
              { id: 'kb-tk-01', am: 'ቀበሌ 01 (ሰለኽለኻ)', en: 'Kebele 01 (Selekleka)' },
              { id: 'kb-tk-02', am: 'ቀበሌ 02 (መደባይ)', en: 'Kebele 02 (Medebay)' },
            ],
          },
        ],
      },
      {
        id: 'zn-central-tigray',
        am: 'ማዕከላዊ ዞን',
        en: 'Central Zone',
        woredas: [
          {
            id: 'wr-axum',
            am: 'አክሱም ወረዳ',
            en: 'Axum Woreda',
            kebeles: [
              { id: 'kb-ax-01', am: 'ቀበሌ 01 (ሃወልቲ)', en: 'Kebele 01 (Hawelti)' },
              { id: 'kb-ax-02', am: 'ቀበሌ 02 (ክንደያ)', en: 'Kebele 02 (Kindeya)' },
            ],
          },
          {
            id: 'wr-adwa',
            am: 'ዓድዋ ወረዳ',
            en: 'Adwa Woreda',
            kebeles: [
              { id: 'kb-adw-01', am: 'ቀበሌ 01 (ዓድዋ)', en: 'Kebele 01 (Adwa)' },
              { id: 'kb-adw-02', am: 'ቀበሌ 02 (ሶሎዳ)', en: 'Kebele 02 (Soloda)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-sidama',
    am: 'ሲዳማ ክልል',
    en: 'Sidama Region',
    zones: [
      {
        id: 'zn-hawassa',
        am: 'ሀዋሳ ዞን',
        en: 'Hawassa Zone',
        woredas: [
          {
            id: 'wr-tabor',
            am: 'ታቦር ወረዳ',
            en: 'Tabor Woreda',
            kebeles: [
              { id: 'kb-tab-01', am: 'ቀበሌ 01 (ፋራ)', en: 'Kebele 01 (Fara)' },
              { id: 'kb-tab-02', am: 'ቀበሌ 02 (ሂጠታ)', en: 'Kebele 02 (Hiteta)' },
            ],
          },
          {
            id: 'wr-tulla',
            am: 'ቱላ ወረዳ',
            en: 'Tulla Woreda',
            kebeles: [
              { id: 'kb-tul-01', am: 'ቀበሌ 01 (ቱላ)', en: 'Kebele 01 (Tulla)' },
              { id: 'kb-tul-02', am: 'ቀበሌ 02 (ጨፌ)', en: 'Kebele 02 (Chefe)' },
            ],
          },
        ],
      },
      {
        id: 'zn-east-sidama',
        am: 'ምስራቅ ሲዳማ ዞን',
        en: 'East Sidama Zone',
        woredas: [
          {
            id: 'wr-yirgalem',
            am: 'ይርጋለም (ዳሌ) ወረዳ',
            en: 'Yirgalem (Dale) Woreda',
            kebeles: [
              { id: 'kb-yir-01', am: 'ቀበሌ 01 (ይርጋለም)', en: 'Kebele 01 (Yirgalem)' },
              { id: 'kb-yir-02', am: 'ቀበሌ 02 (አፖስቶ)', en: 'Kebele 02 (Aposto)' },
            ],
          },
          {
            id: 'wr-aleta-wondo',
            am: 'አለታ ወንዶ ወረዳ',
            en: 'Aleta Wondo Woreda',
            kebeles: [
              { id: 'kb-ale-01', am: 'ቀበሌ 01 (አለታ)', en: 'Kebele 01 (Aleta)' },
              { id: 'kb-ale-02', am: 'ቀበሌ 02 (ወንዶ)', en: 'Kebele 02 (Wondo)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-south-ethiopia',
    am: 'ደቡብ ኢትዮጵያ ክልል',
    en: 'South Ethiopia Region',
    zones: [
      {
        id: 'zn-wolaita',
        am: 'ወላይታ ዞን',
        en: 'Wolaita Zone',
        woredas: [
          {
            id: 'wr-sodo',
            am: 'ሶዶ ወረዳ',
            en: 'Sodo Woreda',
            kebeles: [
              { id: 'kb-sod-01', am: 'ቀበሌ 01 (አራዳ)', en: 'Kebele 01 (Arada)' },
              { id: 'kb-sod-02', am: 'ቀበሌ 02 (መርከብ)', en: 'Kebele 02 (Merkeb)' },
            ],
          },
          {
            id: 'wr-boditi',
            am: 'ቦዲቲ (ዳሞት ጋሌ) ወረዳ',
            en: 'Boditi (Damot Gale) Woreda',
            kebeles: [
              { id: 'kb-bod-01', am: 'ቀበሌ 01 (ቦዲቲ)', en: 'Kebele 01 (Boditi)' },
              { id: 'kb-bod-02', am: 'ቀበሌ 02 (ዳሞት)', en: 'Kebele 02 (Damot)' },
            ],
          },
        ],
      },
      {
        id: 'zn-gamo',
        am: 'ጋሞ ዞን',
        en: 'Gamo Zone',
        woredas: [
          {
            id: 'wr-arba-minch',
            am: 'አርባ ምንጭ ወረዳ',
            en: 'Arba Minch Woreda',
            kebeles: [
              { id: 'kb-arb-01', am: 'ቀበሌ 01 (ሰቻ)', en: 'Kebele 01 (Secha)' },
              { id: 'kb-arb-02', am: 'ቀበሌ 02 (ሲቀላ)', en: 'Kebele 02 (Sikela)' },
            ],
          },
          {
            id: 'wr-chencha',
            am: 'ጨንቻ ወረዳ',
            en: 'Chencha Woreda',
            kebeles: [
              { id: 'kb-che-01', am: 'ቀበሌ 01 (ጨንቻ)', en: 'Kebele 01 (Chencha)' },
              { id: 'kb-che-02', am: 'ቀበሌ 02 (ዶርዜ)', en: 'Kebele 02 (Dorze)' },
            ],
          },
        ],
      },
      {
        id: 'zn-gedeo',
        am: 'ጌዴኦ ዞን',
        en: 'Gedeo Zone',
        woredas: [
          {
            id: 'wr-dilla',
            am: 'ዲላ ወረዳ',
            en: 'Dilla Woreda',
            kebeles: [
              { id: 'kb-dil-01', am: 'ቀበሌ 01 (ሀሮ ወላቡ)', en: 'Kebele 01 (Haro Wolabu)' },
              { id: 'kb-dil-02', am: 'ቀበሌ 02 (ሰሳ)', en: 'Kebele 02 (Sesa)' },
            ],
          },
          {
            id: 'wr-yirgacheffe',
            am: 'ይርጋጨፌ ወረዳ',
            en: 'Yirgacheffe Woreda',
            kebeles: [
              { id: 'kb-ych-01', am: 'ቀበሌ 01 (ይርጋጨፌ)', en: 'Kebele 01 (Yirgacheffe)' },
              { id: 'kb-ych-02', am: 'ቀበሌ 02 (ሃሮሬሳ)', en: 'Kebele 02 (Haroresa)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-central-ethiopia',
    am: 'ማዕከላዊ ኢትዮጵያ ክልል',
    en: 'Central Ethiopia Region',
    zones: [
      {
        id: 'zn-hadiya',
        am: 'ሀዲያ ዞን',
        en: 'Hadiya Zone',
        woredas: [
          {
            id: 'wr-hossana',
            am: 'ሆሳዕና ወረዳ',
            en: 'Hossana Woreda',
            kebeles: [
              { id: 'kb-hos-01', am: 'ቀበሌ 01 (ሴች ዱና)', en: 'Kebele 01 (Sech Duna)' },
              { id: 'kb-hos-02', am: 'ቀበሌ 02 (ጎፈር ሜዳ)', en: 'Kebele 02 (Gofer Meda)' },
            ],
          },
          {
            id: 'wr-lemo',
            am: 'ሌሞ ወረዳ',
            en: 'Lemo Woreda',
            kebeles: [
              { id: 'kb-lem-01', am: 'ቀበሌ 01 (ሊሳና)', en: 'Kebele 01 (Lisana)' },
              { id: 'kb-lem-02', am: 'ቀበሌ 02 (ጃዌ)', en: 'Kebele 02 (Jawe)' },
            ],
          },
        ],
      },
      {
        id: 'zn-gurage',
        am: 'ጉራጌ ዞን',
        en: 'Gurage Zone',
        woredas: [
          {
            id: 'wr-wolkite',
            am: 'ወልቂጤ ወረዳ',
            en: 'Wolkite Woreda',
            kebeles: [
              { id: 'kb-wol-01', am: 'ቀበሌ 01 (በኩር)', en: 'Kebele 01 (Bekur)' },
              { id: 'kb-wol-02', am: 'ቀበሌ 02 (አዲስ ከተማ)', en: 'Kebele 02 (Addis Ketema)' },
            ],
          },
          {
            id: 'wr-butajira',
            am: 'ቡታጅራ ወረዳ',
            en: 'Butajira Woreda',
            kebeles: [
              { id: 'kb-but-01', am: 'ቀበሌ 01 (ቡታጅራ)', en: 'Kebele 01 (Butajira)' },
              { id: 'kb-but-02', am: 'ቀበሌ 02 (መስቃን)', en: 'Kebele 02 (Meskan)' },
            ],
          },
        ],
      },
      {
        id: 'zn-siltie',
        am: 'ስልጤ ዞን',
        en: 'Siltie Zone',
        woredas: [
          {
            id: 'wr-worabe',
            am: 'ወራቤ ወረዳ',
            en: 'Worabe Woreda',
            kebeles: [
              { id: 'kb-wor-01', am: 'ቀበሌ 01 (ወራቤ)', en: 'Kebele 01 (Worabe)' },
              { id: 'kb-wor-02', am: 'ቀበሌ 02 (ዳሎቻ)', en: 'Kebele 02 (Dalocha)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-sw-ethiopia',
    am: 'ደቡብ ምዕራብ ኢትዮጵያ ሕዝቦች ክልል',
    en: 'South West Ethiopia Region',
    zones: [
      {
        id: 'zn-kaffa',
        am: 'ካፋ ዞን',
        en: 'Kaffa Zone',
        woredas: [
          {
            id: 'wr-bonga',
            am: 'ቦንጋ ወረዳ',
            en: 'Bonga Woreda',
            kebeles: [
              { id: 'kb-bon-01', am: 'ቀበሌ 01 (ቦንጋ)', en: 'Kebele 01 (Bonga)' },
              { id: 'kb-bon-02', am: 'ቀበሌ 02 (ሸካ)', en: 'Kebele 02 (Sheka)' },
            ],
          },
        ],
      },
      {
        id: 'zn-bench-sheko',
        am: 'ቤንች ሸኮ ዞን',
        en: 'Bench Sheko Zone',
        woredas: [
          {
            id: 'wr-mizan',
            am: 'ሚዛን አማን ወረዳ',
            en: 'Mizan Aman Woreda',
            kebeles: [
              { id: 'kb-miz-01', am: 'ቀበሌ 01 (አማን)', en: 'Kebele 01 (Aman)' },
              { id: 'kb-miz-02', am: 'ቀበሌ 02 (ሚዛን)', en: 'Kebele 02 (Mizan)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-somali',
    am: 'ሶማሌ ክልል',
    en: 'Somali Region',
    zones: [
      {
        id: 'zn-fafan',
        am: 'ፋፈን ዞን',
        en: 'Fafan Zone',
        woredas: [
          {
            id: 'wr-jigjiga',
            am: 'ጅግጅጋ ወረዳ',
            en: 'Jigjiga Woreda',
            kebeles: [
              { id: 'kb-jig-01', am: 'ቀበሌ 01 (ጅግጅጋ)', en: 'Kebele 01 (Jigjiga)' },
              { id: 'kb-jig-04', am: 'ቀበሌ 04 (ካራ ማራ)', en: 'Kebele 04 (Kara Mara)' },
            ],
          },
          {
            id: 'wr-kebri-beyah',
            am: 'ቀብሪ በያህ ወረዳ',
            en: 'Kebri Beyah Woreda',
            kebeles: [
              { id: 'kb-kby-01', am: 'ቀበሌ 01 (ቀብሪ በያህ)', en: 'Kebele 01 (Kebri Beyah)' },
              { id: 'kb-kby-02', am: 'ቀበሌ 02 (ሀርሺን)', en: 'Kebele 02 (Harshin)' },
            ],
          },
        ],
      },
      {
        id: 'zn-shabelle',
        am: 'ሸበሌ ዞን',
        en: 'Shabelle Zone',
        woredas: [
          {
            id: 'wr-gode',
            am: 'ጎዴ ወረዳ',
            en: 'Gode Woreda',
            kebeles: [
              { id: 'kb-god-01', am: 'ቀበሌ 01 (ጎዴ)', en: 'Kebele 01 (Gode)' },
              { id: 'kb-god-02', am: 'ቀበሌ 02 (ኢሚ)', en: 'Kebele 02 (Imi)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-afar',
    am: 'አፋር ክልል',
    en: 'Afar Region',
    zones: [
      {
        id: 'zn-awsi-rasu',
        am: 'አውሲ ረሱ (ዞን 1)',
        en: 'Awsi Rasu (Zone 1)',
        woredas: [
          {
            id: 'wr-semera',
            am: 'ሰመራ-ሎጊያ ወረዳ',
            en: 'Semera-Logiya Woreda',
            kebeles: [
              { id: 'kb-sem-01', am: 'ቀበሌ 01 (ሰመራ)', en: 'Kebele 01 (Semera)' },
              { id: 'kb-sem-02', am: 'ቀበሌ 02 (ሎጊያ)', en: 'Kebele 02 (Logiya)' },
            ],
          },
          {
            id: 'wr-asayita',
            am: 'አሳይታ ወረዳ',
            en: 'Asayita Woreda',
            kebeles: [
              { id: 'kb-asa-01', am: 'ቀበሌ 01 (አሳይታ)', en: 'Kebele 01 (Asayita)' },
              { id: 'kb-asa-02', am: 'ቀበሌ 02 (በርጋ)', en: 'Kebele 02 (Berga)' },
            ],
          },
        ],
      },
      {
        id: 'zn-kilbati-rasu',
        am: 'ኪልበቲ ረሱ (ዞን 2)',
        en: 'Kilbati Rasu (Zone 2)',
        woredas: [
          {
            id: 'wr-abala',
            am: 'አብአላ ወረዳ',
            en: 'Abala Woreda',
            kebeles: [
              { id: 'kb-aba-01', am: 'ቀበሌ 01 (አብአላ)', en: 'Kebele 01 (Abala)' },
              { id: 'kb-aba-02', am: 'ቀበሌ 02 (ወቃር)', en: 'Kebele 02 (Wokar)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-benishangul',
    am: 'ቤኒሻንጉል ጉሙዝ ክልል',
    en: 'Benishangul-Gumuz Region',
    zones: [
      {
        id: 'zn-assosa',
        am: 'አሶሳ ዞን',
        en: 'Assosa Zone',
        woredas: [
          {
            id: 'wr-assosa',
            am: 'አሶሳ ወረዳ',
            en: 'Assosa Woreda',
            kebeles: [
              { id: 'kb-aso-01', am: 'ቀበሌ 01 (አሶሳ)', en: 'Kebele 01 (Assosa)' },
              { id: 'kb-aso-02', am: 'ቀበሌ 02 (ሆሞሻ)', en: 'Kebele 02 (Homosha)' },
            ],
          },
          {
            id: 'wr-bambasi',
            am: 'ባምባሲ ወረዳ',
            en: 'Bambasi Woreda',
            kebeles: [
              { id: 'kb-bam-01', am: 'ቀበሌ 01 (ባምባሲ)', en: 'Kebele 01 (Bambasi)' },
              { id: 'kb-bam-02', am: 'ቀበሌ 02 (ዳቡስ)', en: 'Kebele 02 (Dabus)' },
            ],
          },
        ],
      },
      {
        id: 'zn-metekel',
        am: 'መተከል ዞን',
        en: 'Metekel Zone',
        woredas: [
          {
            id: 'wr-pawe',
            am: 'ፓዌ ወረዳ',
            en: 'Pawe Woreda',
            kebeles: [
              { id: 'kb-paw-01', am: 'ቀበሌ 01 (ፓዌ)', en: 'Kebele 01 (Pawe)' },
              { id: 'kb-paw-02', am: 'ቀበሌ 02 (አልሙ)', en: 'Kebele 02 (Almu)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-gambella',
    am: 'ጋምቤላ ክልል',
    en: 'Gambella Region',
    zones: [
      {
        id: 'zn-anyuak',
        am: 'አኝዋክ ዞን',
        en: 'Anyuak Zone',
        woredas: [
          {
            id: 'wr-gambella',
            am: 'ጋምቤላ ከተማ ወረዳ',
            en: 'Gambella Town Woreda',
            kebeles: [
              { id: 'kb-gam-01', am: 'ቀበሌ 01 (ኒውላንድ)', en: 'Kebele 01 (Newland)' },
              { id: 'kb-gam-03', am: 'ቀበሌ 03 (ባርባራ)', en: 'Kebele 03 (Barbara)' },
            ],
          },
        ],
      },
      {
        id: 'zn-nuer',
        am: 'ኑዌር ዞን',
        en: 'Nuer Zone',
        woredas: [
          {
            id: 'wr-lare',
            am: 'ላሬ ወረዳ',
            en: 'Lare Woreda',
            kebeles: [
              { id: 'kb-lar-01', am: 'ቀበሌ 01 (ኩርጋንግ)', en: 'Kebele 01 (Kurgang)' },
              { id: 'kb-lar-02', am: 'ቀበሌ 02 (ላሬ)', en: 'Kebele 02 (Lare)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-harari',
    am: 'ሀረሪ ክልል',
    en: 'Harari Region',
    zones: [
      {
        id: 'zn-harar',
        am: 'ሀረር ዞን',
        en: 'Harar Zone',
        woredas: [
          {
            id: 'wr-abadir',
            am: 'አባዲር (ጀጎል) ወረዳ',
            en: 'Abadir (Jegol) Woreda',
            kebeles: [
              { id: 'kb-har-01', am: 'ቀበሌ 01 (ጀጎል)', en: 'Kebele 01 (Jegol)' },
              { id: 'kb-har-02', am: 'ቀበሌ 02 (አባዲር)', en: 'Kebele 02 (Abadir)' },
            ],
          },
          {
            id: 'wr-shenkor',
            am: 'ሸንኮር ወረዳ',
            en: 'Shenkor Woreda',
            kebeles: [
              { id: 'kb-har-03', am: 'ቀበሌ 03 (ሸንኮር)', en: 'Kebele 03 (Shenkor)' },
              { id: 'kb-har-04', am: 'ቀበሌ 04 (አሚር ኑር)', en: 'Kebele 04 (Amir Nur)' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'reg-diredawa',
    am: 'ድሬዳዋ ከተማ አስተዳደር',
    en: 'Dire Dawa City Administration',
    zones: [
      {
        id: 'zn-diredawa',
        am: 'ድሬዳዋ ከተማ ዞን',
        en: 'Dire Dawa Urban Zone',
        woredas: [
          {
            id: 'wr-kezira',
            am: 'ከዚራ (ወረዳ 01)',
            en: 'Kezira (Woreda 01)',
            kebeles: [
              { id: 'kb-dd-01', am: 'ቀበሌ 01 (ከዚራ)', en: 'Kebele 01 (Kezira)' },
              { id: 'kb-dd-02', am: 'ቀበሌ 02 (ሳቢያን)', en: 'Kebele 02 (Sabian)' },
            ],
          },
          {
            id: 'wr-melka-jebdu',
            am: 'መልካ ጀብዱ ወረዳ',
            en: 'Melka Jebdu Woreda',
            kebeles: [
              { id: 'kb-dd-09', am: 'ቀበሌ 09 (መልካ ጀብዱ)', en: 'Kebele 09 (Melka Jebdu)' },
              { id: 'kb-dd-10', am: 'ቀበሌ 10 (አሸዋ)', en: 'Kebele 10 (Ashewa)' },
            ],
          },
        ],
      },
    ],
  },
];

export interface AdminLocationValue {
  regionAm: string;
  regionEn: string;
  zoneAm: string;
  zoneEn: string;
  woredaAm: string;
  woredaEn: string;
  kebeleAm: string;
  kebeleEn: string;
}

export function findRegionByName(name?: string): RegionEntry | undefined {
  if (!name) return undefined;
  const n = name.trim();
  return ETHIOPIA_ADMIN_DIVISIONS.find(
    (r) => r.am === n || r.en === n || r.am.startsWith(n) || r.en.startsWith(n)
  );
}

export function findZoneByName(region: RegionEntry | undefined, name?: string): ZoneEntry | undefined {
  if (!region || !name) return undefined;
  const n = name.trim();
  return region.zones.find((z) => z.am === n || z.en === n || z.am.startsWith(n) || z.en.startsWith(n));
}

export function findWoredaByName(zone: ZoneEntry | undefined, name?: string): WoredaEntry | undefined {
  if (!zone || !name) return undefined;
  const n = name.trim();
  return zone.woredas.find((w) => w.am === n || w.en === n || w.am.startsWith(n) || w.en.startsWith(n));
}

export const REGION_SHORT_CODES: Record<string, string> = {
  'reg-addis': 'AA',
  'reg-oromia': 'OR',
  'reg-amhara': 'AM',
  'reg-tigray': 'TG',
  'reg-sidama': 'SD',
  'reg-south-ethiopia': 'SE',
  'reg-central-ethiopia': 'CE',
  'reg-sw-ethiopia': 'SW',
  'reg-somali': 'SM',
  'reg-afar': 'AF',
  'reg-benishangul': 'BG',
  'reg-gambella': 'GM',
  'reg-harari': 'HR',
  'reg-diredawa': 'DD',
};

export function buildRecruitLocationCode(
  regionName?: string,
  zoneName?: string,
  woredaName?: string
): string {
  const reg = findRegionByName(regionName);
  if (!reg) return 'ET0000';
  const regCode = REGION_SHORT_CODES[reg.id] ?? 'ET';
  const zoneIdx = zoneName
    ? reg.zones.findIndex(
        (z) => z.am === zoneName.trim() || z.en === zoneName.trim() || z.am.startsWith(zoneName.trim())
      )
    : -1;
  const zoneCode = zoneIdx >= 0 ? String(zoneIdx + 1).padStart(2, '0') : '00';
  const zone = zoneIdx >= 0 ? reg.zones[zoneIdx] : undefined;
  const woredaIdx =
    zone && woredaName
      ? zone.woredas.findIndex(
          (w) => w.am === woredaName.trim() || w.en === woredaName.trim() || w.am.startsWith(woredaName.trim())
        )
      : -1;
  const woredaCode = woredaIdx >= 0 ? String(woredaIdx + 1).padStart(2, '0') : '00';
  return `${regCode}${zoneCode}${woredaCode}`;
}

export function generateTempRecruitId(params: {
  regionAm?: string;
  zoneAm?: string;
  woredaAm?: string;
  trainingCenterCode?: string;
  intakeRound?: string;
  existingCodes: string[];
  entryDateIso?: string;
}): string {
  const locCode = buildRecruitLocationCode(params.regionAm, params.zoneAm, params.woredaAm);
  const tcPart =
    (params.trainingCenterCode ?? 'TC')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '') || 'TC';
  const roundDigits = (params.intakeRound ?? '').replace(/\D/g, '') || '01';
  const roundPart = `Z${roundDigits.padStart(2, '0')}`;

  const dateIso = params.entryDateIso ?? new Date().toISOString().slice(0, 10);
  const ethYear = isoToEthiopic(dateIso).year;
  const yearSuffix = String(ethYear).slice(-2).padStart(2, '0');

  const usedSet = new Set(
    params.existingCodes.map((c) => c.trim().toLowerCase()).filter(Boolean)
  );
  const usedSeqSet = new Set<number>();

  let maxSeq = 0;
  for (const code of params.existingCodes) {
    const trimmed = code.trim();
    const mNew = trimmed.match(/-(\d{6})-(\d{2})$/);
    const mLegacy = !mNew ? trimmed.match(/-(\d{4,})(\d{2})$/) : null;
    const seqStr = mNew ? mNew[1] : mLegacy ? mLegacy[1] : null;
    if (seqStr) {
      const seq = Number(seqStr);
      if (Number.isFinite(seq) && seq > 0) {
        usedSeqSet.add(seq);
        if (seq > maxSeq) maxSeq = seq;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${locCode}-${tcPart}-${roundPart}-${String(nextSeq).padStart(6, '0')}-${yearSuffix}`;
  while (usedSet.has(candidate.toLowerCase()) || usedSeqSet.has(nextSeq)) {
    nextSeq += 1;
    candidate = `${locCode}-${tcPart}-${roundPart}-${String(nextSeq).padStart(6, '0')}-${yearSuffix}`;
  }

  return candidate;
}

export function generatePermanentMilitaryId(params: {
  existingMilitaryIds: string[];
  entryDateIso?: string;
}): string {
  const dateIso = params.entryDateIso ?? new Date().toISOString().slice(0, 10);
  const ethYear = isoToEthiopic(dateIso).year;
  const yearSuffix = String(ethYear).slice(-2).padStart(2, '0');

  const usedSet = new Set(
    params.existingMilitaryIds.map((id) => id.trim().toLowerCase()).filter(Boolean)
  );
  const usedSeqSet = new Set<number>();

  // First 6 digits are strictly sequential across ALL individuals (regardless of year);
  // Last 2 digits hold the 2-digit Ethiopian calendar year of contract/oath signing.
  let maxSeq = 0;
  for (const id of params.existingMilitaryIds) {
    const match = id.trim().match(/^(\d{6})(\d{2})$/);
    if (match) {
      const seq = Number(match[1]);
      if (Number.isFinite(seq) && seq > 0) {
        usedSeqSet.add(seq);
        if (seq > maxSeq) maxSeq = seq;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${String(nextSeq).padStart(6, '0')}${yearSuffix}`;
  while (usedSet.has(candidate.toLowerCase()) || usedSeqSet.has(nextSeq)) {
    nextSeq += 1;
    candidate = `${String(nextSeq).padStart(6, '0')}${yearSuffix}`;
  }

  return candidate;
}


