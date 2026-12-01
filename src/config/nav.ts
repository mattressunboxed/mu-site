// Main navigation. Content and links match the live mega menu (1 Dec 2026);
// layout follows the Figma Nav, Mega menu and Mobile menu components (84:3523, 84:3850, 84:4426).

export interface NavLink {
  label: string;
  href: string;
  sub?: string;
}
export interface NavColumn {
  heading: string;
  links: NavLink[];
  more?: NavLink;
  /** Light blue column at the right edge of the panel. */
  accent?: boolean;
  /** Compare tool card instead of a link list. */
  card?: { title: string; text: string; cta: NavLink };
  /** Leave this column out of the mobile screen. */
  desktopOnly?: boolean;
}
export interface NavMenu {
  id: 'mattresses' | 'brands' | 'comparisons';
  label: string;
  columns: NavColumn[];
  /** Link at the foot of the mobile screen. */
  mobileMore: NavLink;
}

const CMP = '/comparisons/mattress-comparisons';

export const MENUS: NavMenu[] = [
  {
    id: 'mattresses',
    label: 'Mattresses',
    mobileMore: { label: 'View all mattresses', href: '/mattresses' },
    columns: [
      {
        heading: 'By size',
        links: [
          { label: 'Single', sub: '3ft x 6ft 3in', href: '/mattress-sizes/uk-single' },
          { label: 'Small Double', sub: '4ft x 6ft 3in', href: '/mattress-sizes/uk-small-double' },
          { label: 'Double', sub: '4ft 6in x 6ft 3in', href: '/mattress-sizes/uk-double' },
          { label: 'King Size', sub: '5ft x 6ft 6in', href: '/mattress-sizes/uk-king' },
          { label: 'Super King', sub: '6ft x 6ft 6in', href: '/mattress-sizes/uk-super-king' },
        ],
        more: { label: 'View all sizes', href: '/mattress-sizes' },
      },
      {
        heading: 'By type',
        links: [
          { label: 'Memory Foam', sub: 'Moulds to your shape', href: '/mattress-type/memory-foam' },
          { label: 'Pocket Spring', sub: 'Springs that move independently', href: '/mattress-type/pocket-spring' },
          { label: 'Hybrid', sub: 'Springs with a foam top', href: '/mattress-type/hybrid' },
          { label: 'Orthopaedic', sub: 'A firmer, more supportive feel', href: '/mattress-type/orthopaedic' },
          { label: 'Foam', sub: 'Light and often budget friendly', href: '/mattress-type/foam' },
        ],
        more: { label: 'View all types', href: '/mattress-type' },
      },
      {
        heading: 'By firmness',
        links: [
          { label: 'Soft', sub: 'Sink-in comfort', href: '/firmness/soft' },
          { label: 'Medium Soft', sub: 'Cushioned with some support', href: '/firmness/medium-soft' },
          { label: 'Medium', sub: 'A balance of give and support', href: '/firmness/medium' },
          { label: 'Medium Firm', sub: 'Supportive with a little give', href: '/firmness/medium-firm' },
          { label: 'Firm', sub: 'Flat, even support', href: '/firmness/firm' },
        ],
        more: { label: 'View all firmness levels', href: '/firmness' },
      },
      {
        heading: 'Quick links',
        accent: true,
        desktopOnly: true,
        links: [
          { label: 'Find the perfect mattress', sub: 'Take the quick quiz', href: '/mattress-quiz' },
          { label: 'Sleeping positions', sub: 'Side, back, front or combination', href: '/sleeping-positions' },
          { label: 'Best mattresses UK', href: '/articles/best-mattress-brands-uk' },
          { label: 'Mattress buying guide', href: '/articles/mattress-buying-guide-uk' },
          { label: 'Mattresses under £500', href: '/articles/best-budget-mattress-uk' },
          { label: 'Best mattress for back pain', href: '/articles/best-mattress-for-back-pain-uk' },
        ],
      },
    ],
  },
  {
    id: 'brands',
    label: 'Brands',
    mobileMore: { label: 'View all brands', href: '/brands' },
    columns: [
      {
        heading: 'Online brands',
        links: [
          { label: 'Simba', href: '/brands/simba' },
          { label: 'Emma', href: '/brands/emma' },
          { label: 'Nectar', href: '/brands/nectar' },
          { label: 'Otty', href: '/brands/otty' },
          { label: 'Eve', href: '/brands/eve-sleep' },
        ],
        more: { label: 'View all brands', href: '/brands' },
      },
      {
        heading: 'Established brands',
        links: [
          { label: 'Silentnight', href: '/brands/silentnight' },
          { label: 'Tempur', href: '/brands/tempur' },
          { label: 'Hypnos', href: '/brands/hypnos' },
          { label: 'Sleepeezee', href: '/brands/sleepeezee' },
          { label: 'Vispring', href: '/brands/vispring' },
        ],
        more: { label: 'View all brands', href: '/brands' },
      },
      {
        heading: 'Quick links',
        accent: true,
        links: [
          { label: 'All brands', href: '/brands' },
          { label: 'Retailers', href: '/retailers' },
          { label: 'Brand comparisons', href: CMP },
          { label: 'Discount codes', href: '/discounts-offers' },
        ],
      },
    ],
  },
  {
    id: 'comparisons',
    label: 'Comparisons',
    mobileMore: { label: 'View all comparisons', href: CMP },
    columns: [
      {
        heading: 'Brand vs brand',
        links: [
          { label: 'Simba vs Emma', sub: 'Simba Hybrid vs Emma Original', href: `${CMP}/simba-vs-emma` },
          { label: 'Simba vs Tempur', sub: 'Simba Hybrid vs Tempur Ease', href: `${CMP}/simba-vs-tempur-mattress-review` },
          { label: 'Simba vs Otty', sub: 'Simba Hybrid vs Otty Hybrid', href: `${CMP}/simba-vs-otty-mattress-review` },
          { label: 'Emma vs Tempur', sub: 'Emma Original vs Tempur Ease', href: `${CMP}/emma-vs-tempur-mattress-review` },
          { label: 'Emma vs Nectar', sub: 'Emma Original vs Nectar Memory Foam', href: `${CMP}/emma-vs-nectar-mattress-review` },
        ],
        more: { label: 'View all comparisons', href: CMP },
      },
      {
        heading: 'By mattress type',
        links: [
          { label: 'Hybrid vs memory foam', href: `${CMP}/hybrid-vs-memory-foam-mattress` },
          { label: 'Foam vs spring', href: `${CMP}/foam-vs-spring-mattress` },
          { label: 'Memory foam vs spring', href: `${CMP}/memory-foam-vs-spring-mattress` },
          { label: 'Open coil vs pocket sprung', href: `${CMP}/open-coil-vs-pocket-sprung-mattress` },
          { label: 'Firm vs medium firm', href: `${CMP}/firm-vs-medium-firm-mattress` },
        ],
      },
      {
        heading: 'Compare tool',
        accent: true,
        links: [],
        card: {
          title: 'Compare up to three mattresses',
          text: 'Pick any three and see them side by side',
          cta: { label: 'Start comparing', href: '/comparisons/compare' },
        },
      },
    ],
  },
];

export const NAV_LINKS: (NavLink & { sale?: boolean })[] = [
  { label: 'Guides', href: '/articles' },
  { label: 'Sale', href: '/discounts-offers', sale: true },
];

export const NAV_CTA: NavLink = { label: 'View all mattresses', href: '/mattresses' };
export const QUIZ_PROMPT = { lead: 'Find your perfect mattress.', label: 'Take the quick quiz', href: '/mattress-quiz' };

export const POPULAR_CHIPS: NavLink[] = [
  { label: 'On sale', href: '/discounts-offers' },
  { label: 'Under £500', href: '/articles/best-budget-mattress-uk' },
  { label: 'Hybrid', href: '/mattress-type/hybrid' },
  { label: 'King Size', href: '/mattress-sizes/uk-king' },
];

export const FOOTER_COLUMNS: { heading: string; links: NavLink[] }[] = [
  {
    heading: 'Browse Mattresses',
    links: [
      { label: 'All mattresses', href: '/mattresses' },
      { label: 'By size', href: '/mattress-sizes' },
      { label: 'By type', href: '/mattress-type' },
      { label: 'By firmness', href: '/firmness' },
      { label: 'Discounts and offers', href: '/discounts-offers' },
    ],
  },
  {
    heading: 'Brands',
    links: [
      { label: 'All brands', href: '/brands' },
      { label: 'Emma', href: '/brands/emma' },
      { label: 'Simba', href: '/brands/simba' },
      { label: 'Tempur', href: '/brands/tempur' },
      { label: 'Hypnos', href: '/brands/hypnos' },
    ],
  },
  {
    heading: 'Comparisons',
    links: [
      { label: 'All comparisons', href: CMP },
      { label: 'Simba vs Emma', href: `${CMP}/simba-vs-emma` },
      { label: 'Simba vs Tempur', href: `${CMP}/simba-vs-tempur-mattress-review` },
      { label: 'Hybrid vs Memory Foam', href: `${CMP}/hybrid-vs-memory-foam-mattress` },
      { label: 'Foam vs Spring', href: `${CMP}/foam-vs-spring-mattress` },
    ],
  },
  {
    heading: 'Guides & Sleep',
    links: [
      { label: 'All guides', href: '/articles' },
      { label: 'Mattress buying guide', href: '/articles/mattress-buying-guide-uk' },
      { label: 'UK mattress sizes', href: '/mattress-sizes' },
      { label: 'Sleep advice', href: '/categories/sleep-wellness' },
    ],
  },
  {
    heading: 'Useful Info',
    links: [
      { label: 'About us', href: '/about-us' },
      { label: 'How we test', href: '/how-we-test' },
      { label: 'How we make money', href: '/how-we-make-money' },
      { label: 'Editorial policy', href: '/editorial-policy' },
      { label: 'Our authors', href: '/authors' },
      { label: 'Contact', href: '/contact-us' },
      { label: 'Glossary', href: '/glossary' },
      { label: 'Report a price error', href: '/contact-us' },
    ],
  },
];
