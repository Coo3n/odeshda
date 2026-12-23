// Demo wardrobe. There are no real packshots yet, so each garment carries a fabric colour:
// the rail shows it as a hatched chip and the placeholder mannequin wears it. Add `src` when cutouts exist.
window.SG_DEMO_WARDROBE = [
  { id: 'g-coat', name: 'Camel wool coat', category: 'outerwear', color: '#B08D62', length: 'long' },
  { id: 'g-knit', name: 'Charcoal merino crew', category: 'tops', color: '#3B3936', sleeve: 'long' },
  { id: 'g-trouser', name: 'Ecru wide trouser', category: 'bottoms', color: '#D9CFBD', cut: 'trouser' },
  { id: 'g-tank', name: 'Ivory rib tank', category: 'tops', color: '#E8E0D2', sleeve: 'none' },
  { id: 'g-denim', name: 'Washed indigo denim', category: 'bottoms', color: '#4E5F78', cut: 'trouser' },
  { id: 'g-blazer', name: 'Black tailored blazer', category: 'outerwear', color: '#262422', length: 'short' },
  { id: 'g-shirt', name: 'Sky oxford shirt', category: 'tops', color: '#AEBFCF', sleeve: 'long' },
  { id: 'g-skirt', name: 'Graphite pleated skirt', category: 'bottoms', color: '#4A4744', cut: 'skirt' },
];
window.SG_FILTERS = [
  { value: 'all', label: 'All' }, { value: 'tops', label: 'Tops' },
  { value: 'outerwear', label: 'Outerwear' }, { value: 'bottoms', label: 'Bottoms' },
];
window.SG_FACE_SLOTS = [{ key: 'front', label: 'Front' }, { key: 'left', label: 'Left 3/4' }, { key: 'right', label: 'Right 3/4' }];
