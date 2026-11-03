// Design Fidelity Rules, carried over from the Base44 MockupGenie build guide.
// Every change to this app must keep all five true. They exist because image
// models redraw whatever they are given: the only way to guarantee an Etsy
// buyer gets exactly what the photo shows is to never let a model draw the design.

export const RULES = [
  ['R1', 'The design file is never sent to an image generator. This app makes no network request with it at all: it is opened and read in your browser only.'],
  ['R2', 'Every card pixel in a final mockup comes from your original design file, via the compositing code. Caption text and arrows are drawn only beside the product: an overlay that would touch it is refused. The one exception is an arrow\'s tip, which may reach a short way (3% of the frame) onto the product so it can point at the printed surface.'],
  ['R3', 'Scene changes happen to the raw key-colour scene, and the design is composited again afterwards.'],
  ['R4', 'The design is never cropped. If an export crop cannot hold the whole card, the app shows an error instead of trimming it. Two exceptions: in the Pile layout, the cards around the hero run off the frame edge, as in a real pile, but the hero card on top is always whole; and a mat, a large product shown in a room, may run off the frame like in any real photo. The part that shows is never squeezed to fit: a mat that runs off the frame needs its corners set by hand.'],
  ['R5', 'The only changes to design pixels are the perspective warp, a lighting multiply and a paper or fabric texture. Lighting and texture are sliders that can be set to 0.'],
];

export class FidelityError extends Error {}
