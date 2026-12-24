// The 36 states and the FCT, for the optional profile field and state boards.
// Keys match Trivia-BE App\Support\NigerianStates (stored on users.state).
export const STATES = [
  ['abia', 'Abia'], ['adamawa', 'Adamawa'], ['akwa-ibom', 'Akwa Ibom'], ['anambra', 'Anambra'],
  ['bauchi', 'Bauchi'], ['bayelsa', 'Bayelsa'], ['benue', 'Benue'], ['borno', 'Borno'],
  ['cross-river', 'Cross River'], ['delta', 'Delta'], ['ebonyi', 'Ebonyi'], ['edo', 'Edo'],
  ['ekiti', 'Ekiti'], ['enugu', 'Enugu'], ['fct', 'FCT Abuja'], ['gombe', 'Gombe'],
  ['imo', 'Imo'], ['jigawa', 'Jigawa'], ['kaduna', 'Kaduna'], ['kano', 'Kano'],
  ['katsina', 'Katsina'], ['kebbi', 'Kebbi'], ['kogi', 'Kogi'], ['kwara', 'Kwara'],
  ['lagos', 'Lagos'], ['nasarawa', 'Nasarawa'], ['niger', 'Niger'], ['ogun', 'Ogun'],
  ['ondo', 'Ondo'], ['osun', 'Osun'], ['oyo', 'Oyo'], ['plateau', 'Plateau'],
  ['rivers', 'Rivers'], ['sokoto', 'Sokoto'], ['taraba', 'Taraba'], ['yobe', 'Yobe'],
  ['zamfara', 'Zamfara'],
].map(([key, name]) => ({ key, name }));

export const stateName = (key) => STATES.find((s) => s.key === key)?.name ?? null;
