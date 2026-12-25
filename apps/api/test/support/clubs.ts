import type { FixtureTeam } from '@krikbuzz/shared';

/*
 * Made-up teams for the tests. A test can say exactly who scores what without anybody wondering
 * whether it really happened, and it does not change when a real side does.
 */

export const KOCHI: FixtureTeam = {
  code: 'KOK',
  name: 'Kochi Krakens',
  city: 'Kochi',
  colour: 'violet',
  keeper: 'Unni Raghavan',
  lineup: [
    'Aarav Menon',
    'Dev Pillai',
    'Rohan Varkey',
    'Nikhil Nambiar',
    'Unni Raghavan',
    'Joel Kurian',
    'Sajan Kuruvilla',
    'Adil Rahman',
    'Vivek Warrier',
    'Kiran Dasan',
    'Basil Chacko',
  ],
};

export const JAIPUR: FixtureTeam = {
  code: 'JAC',
  name: 'Jaipur Jackals',
  city: 'Jaipur',
  colour: 'coral',
  keeper: 'Harsh Choudhary',
  lineup: [
    'Manav Meena',
    'Arjun Shekhawat',
    'Veer Rathore',
    'Kabir Solanki',
    'Harsh Choudhary',
    'Ishaan Purohit',
    'Yash Bhati',
    'Rudra Gehlot',
    'Lakshya Saini',
    'Tanmay Vyas',
    'Samar Khangarot',
  ],
};
