// Invented sample children for the demo. No real customer data.
import type { Personalisation } from './personalisation.ts';

export const SAMPLES: Array<{ id: string; child: Personalisation }> = [
  {
    id: 'sample-zoe',
    child: { childName: 'Zoë', hair: 'pigtails', glasses: 'round', outfit: 'dungarees', dedication: 'For our curious girl, who always looks up. Love from Gran and Grandad.' },
  },
  {
    id: 'sample-maximiliano',
    child: { childName: 'Maximiliano José', hair: 'curly', glasses: 'none', outfit: 'hoodie', dedication: 'Keep shining, little explorer.' },
  },
];
