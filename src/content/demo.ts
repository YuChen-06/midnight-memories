import type { Memory, Manifest } from './manifest.ts'

const base = import.meta.env?.BASE_URL ?? '/'

function photo(
  number: number,
  groupId: string,
  title: string,
  date: string,
  note: string,
  featured = false,
): Memory {
  const id = `demo-${number}`
  const path = `${base}demo/${String(number).padStart(2, '0')}`
  const details = {
    id, groupId, title, date, note, featured,
    thumbnail: `${path}-sm.webp`,
    image: `${path}.webp`,
  }
  if (number === 3) return { ...details, type: 'live-photo', photoSrc: details.image, videoSrc: `${path}.mp4` }
  if (number === 6) return { ...details, type: 'motion-video', videoSrc: `${path}.mp4` }
  return { ...details, type: 'image' }
}

export const demo: Manifest = {
  groups: [
    { id: 'snow', title: 'First Snow', icon: 'snow' },
    { id: 'getaways', title: 'Getaways', icon: 'mountain' },
    { id: 'together', title: 'Together', icon: 'heart' },
    { id: 'christmas', title: 'Christmas', icon: 'tree' },
    { id: 'after-hours', title: 'After Hours', icon: 'moon' },
  ],
  memories: [
    photo(1, 'snow', 'The Porch Light', '2025-11-18', 'You left every light on so I could find the cabin in the snow.', true),
    photo(2, 'snow', 'Before Breakfast', '2025-11-19', 'I followed your boots all the way to the sunrise.', true),
    photo(3, 'snow', 'Lamplight', '2025-11-21', 'We walked the long way home just to see these come on.'),
    photo(4, 'snow', 'Ice Blue', '2025-11-22', 'I could hear the river under the thin ice at our feet.'),
    photo(5, 'snow', 'Borrowed Hat', '2025-11-23', 'He got your hat and my good scarf.'),
    photo(6, 'snow', 'The Evening Train', '2025-11-26', 'You waved at every window. Someone in the last car waved back.'),
    photo(7, 'snow', 'Quiet Orchard', '2025-11-28', 'The only sound was the squeak of our boots.'),
    photo(8, 'snow', 'Across the Water', '2025-11-29', 'We tried to guess which little window was ours.'),
    photo(9, 'snow', 'Red Gondola', '2025-11-30', 'Your mitten left a perfect print on the glass.'),
    photo(10, 'snow', 'Violet Sky', '2025-12-01', 'You woke me up and handed me my coat without a word.'),

    photo(11, 'getaways', 'Rosewater', '2025-01-11', 'The lake went pink while you were pouring the coffee.', true),
    photo(12, 'getaways', 'Northern Lights', '2025-02-07', 'We watched the sky move from the steps of our little cabin.', true),
    photo(13, 'getaways', 'Up Early', '2025-02-15', 'We heard the burners before we saw the balloons.'),
    photo(14, 'getaways', 'Last Lift', '2025-02-16', 'I finally looked down when you squeezed my hand.'),
    photo(15, 'getaways', 'End of the Dock', '2025-03-08', 'We sat with our heels knocking against the wood.'),
    photo(16, 'getaways', 'Between Peaks', '2025-03-09', 'You drew that ridge on the back of our map.'),
    photo(17, 'getaways', 'Window Seat', '2025-03-15', 'Next time we take that train, you get the window.'),
    photo(18, 'getaways', 'One Small Tent', '2025-10-04', 'Our socks dried on the guy ropes in the moonlight.'),
    photo(19, 'getaways', 'West Point', '2025-10-18', 'We split a bag of hot chips below the lighthouse.'),
    photo(20, 'getaways', 'Supper at Six', '2025-11-08', 'I could smell the woodsmoke halfway up the hill.'),

    photo(21, 'together', 'Stay a Minute', '2025-01-04', 'You tucked my cold hand into your coat pocket.', true),
    photo(22, 'together', 'Room for Two', '2025-02-14', 'You kept the umbrella over me. Your left shoulder was soaked.', true),
    photo(23, 'together', 'Our Corner', '2025-03-21', 'Same railing, same view, a whole year since our first kiss.'),
    photo(24, 'together', 'Slow Walk', '2025-03-22', 'We made it three lamps before you started singing again.'),
    photo(25, 'together', 'Out of Signal', '2025-10-05', 'We lay awake naming constellations we made up.'),
    photo(26, 'together', 'Two Sugars', '2025-11-02', 'You remembered which mug was mine after one visit.'),
    photo(27, 'together', 'Under Green Skies', '2025-02-08', 'I watched the lights in your eyes for a while.'),
    photo(28, 'together', 'The Countdown', '2025-01-01', 'You kissed me at eight and we missed the rest.'),
    photo(29, 'together', 'Family Portrait', '2025-11-24', 'Apparently this is how tall you think I am.'),
    photo(30, 'together', 'A Little Sail', '2025-10-19', 'We picked out a name for a boat we’ll probably never own.'),

    photo(31, 'christmas', 'Tree Lighting', '2025-12-05', 'The whole square went quiet for a second when the star lit up.', true),
    photo(32, 'christmas', 'The Red One', '2025-12-07', 'Your grandmother wrapped this one in an old silk scarf.', true),
    photo(33, 'christmas', 'Along the Eaves', '2025-12-10', 'You held the ladder and I untangled a mile of lights.'),
    photo(34, 'christmas', 'Candlelight', '2025-12-12', 'We let the candles burn low and left the dishes till morning.'),
    photo(35, 'christmas', 'Market Night', '2025-12-13', 'You bought my present while I was in line for cider.'),
    photo(36, 'christmas', 'Blue and Gold', '2025-12-14', 'We picked one each and hung them side by side.'),
    photo(37, 'christmas', 'The Little Fir', '2025-12-18', 'We had just enough lights to reach the bottom branch.'),
    photo(38, 'christmas', 'No Peeking', '2025-12-23', 'I know you shook the green one.'),
    photo(39, 'christmas', 'Paper Star', '2025-12-24', 'A little crooked where we glued it back together.'),
    photo(40, 'christmas', 'Midnight Bells', '2025-12-25', 'We could still hear the singing from the church steps.'),

    photo(41, 'after-hours', 'Still Awake', '2025-01-03', 'I counted all the lit windows until you called.', true),
    photo(42, 'after-hours', 'Copper Moon', '2025-03-14', 'You pulled over so we could watch it clear the pines.', true),
    photo(43, 'after-hours', 'Second Show', '2025-07-04', 'I liked the fireworks in the water best.'),
    photo(44, 'after-hours', 'The Crossing', '2025-09-06', 'Our last bus traced that string of lights across the river.'),
    photo(45, 'after-hours', 'Night Watch', '2025-10-18', 'We timed the sweep of the lighthouse with your old watch.'),
    photo(46, 'after-hours', 'Last Footprints', '2025-11-21', 'The snow had already covered our tracks on the way back.'),
    photo(47, 'after-hours', 'Past Bedtime', '2025-02-09', 'You unzipped the tent and the whole sky was dancing.'),
    photo(48, 'after-hours', 'Moonrise Downtown', '2025-12-04', 'We missed our ferry and got this view instead.'),
    photo(49, 'after-hours', 'Double Aurora', '2025-02-10', 'For a moment the river was as bright as the sky.'),
    photo(50, 'after-hours', 'Make a Wish', '2025-12-14', 'We both saw it. I’m still keeping my wish a secret.'),
  ],
}

export default demo
