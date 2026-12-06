import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isEditingText } from '../js/controls.js';
import { CUSTOM_LIMIT, interpretCustomPreferences, parseDreamPrompt, preferredHouse, promptTags, suiteLabel } from '../js/custom.js';
import { customFeatures, generatedPlan, petPositions, roomCenter } from '../js/layout.js';
import { houses } from '../js/prompts.js';
import { initialState, reduce } from '../js/state.js';
import { interpretTranscript } from '../js/voice.js';

const apply = (text, scope = 'house', state = initialState()) => reduce(state, { type: 'custom', key: 'note', text, scope });

test('0001: choosing a city preset overrides a mixed prompt without removing its house or furniture', () => {
  const mixed = apply('A villa in Kyoto with a piano');
  assert.equal(interpretCustomPreferences(mixed).city.scene, 'temple');
  const preset = reduce(mixed, { type: 'select', selections: { city: 'new_york' } });
  for (const state of [preset, JSON.parse(JSON.stringify(preset))]) {
    const design = interpretCustomPreferences(state);
    assert.equal(design.city.id, 'new_york');
    assert.equal(design.city.label, 'New York');
    assert.equal(design.city.scene, undefined);
    assert.equal(design.spec.city, '');
    assert.equal(design.house.id, 'mansion');
    assert.deepEqual(design.spec.props.map(prop => prop.id), ['piano']);
  }
  const legacy = { ...mixed, custom: { house: '', city: '', tone: '', note: mixed.custom.note } };
  delete legacy.customNoteFields;
  assert.equal(interpretCustomPreferences(legacy).city.scene, 'temple');
  assert.equal(interpretCustomPreferences(reduce(legacy, { type: 'select', selections: { city: 'new_york' } })).city.id, 'new_york');
  assert.equal(interpretCustomPreferences(reduce(mixed, { type: 'select', selections: { house: 'condo' } })).house.id, 'condo');
});

test('0002: scoped custom answers merge and preserve the earlier scenery and layout', () => {
  const city = apply('Kyoto', 'city');
  const tone = apply('lavender and birch', 'tone', city);
  assert.equal(tone.custom.city, 'Kyoto');
  assert.equal(tone.custom.tone, 'lavender and birch');
  assert.equal(interpretCustomPreferences(tone).city.scene, 'temple');
  const mixed = apply('A villa in Kyoto with a piano');
  const newTone = apply('lavender and birch', 'tone', mixed);
  assert.equal(newTone.custom.note, mixed.custom.note);
  assert.equal(interpretCustomPreferences(newTone).tone.label, 'lavender and birch');
  assert.deepEqual(interpretCustomPreferences(newTone).spec.props.map(prop => prop.id), ['piano']);
  const cleared = reduce(newTone, { type: 'clear-custom', key: 'note' });
  assert.equal(cleared.custom.tone, 'lavender and birch');
  assert.equal(cleared.custom.city, '');
});

test('editing a custom note drops removed features and fields, but keeps an independently entered tone', () => {
  const original = apply('A villa in Kyoto with a piano');
  const otherStep = apply('lavender and birch', 'tone', original);
  const withoutPiano = apply('A villa in Kyoto', 'house', JSON.parse(JSON.stringify(otherStep)));
  assert.equal(withoutPiano.custom.note, 'A villa in Kyoto');
  assert.deepEqual(interpretCustomPreferences(withoutPiano).spec.props, []);
  const withoutCity = apply('A villa with a piano', 'house', withoutPiano);
  const design = interpretCustomPreferences(withoutCity);
  assert.equal(design.city.id, initialState().selections.city);
  assert.equal(design.spec.city, '');
  assert.deepEqual(design.spec.props.map(prop => prop.id), ['piano']);
  assert.equal(design.tone.label, 'lavender and birch');
});

test('one sentence can mix a work studio, room counts, arbitrary towns, colors, furniture, and pets', () => {
  const text = 'Work studio in Saint-Rémy, 5 bedrooms, five bathrooms, warm sage, a dog and a piano';
  const spec = parseDreamPrompt(text);
  assert.equal(spec.city, 'Saint-Rémy');
  assert.equal(spec.tone, 'warm sage');
  assert.equal(suiteLabel(spec), '5 Bed · 5 Bath');
  assert.deepEqual(spec.rooms.map(r => r.id), ['studio']);
  assert.deepEqual(spec.props.map(p => p.id), ['desk', 'piano']);
  assert.deepEqual(spec.pets.map(p => p.id), ['dog']);
  assert.deepEqual(promptTags(spec), ['5 Bed · 5 Bath', 'Work Studio', 'Desk', 'Piano', 'Dog', 'Saint-Rémy', 'warm sage']);
  for (const scope of ['house', 'city', 'tone']) assert.deepEqual(interpretCustomPreferences(apply(text, scope)).spec, spec);
});

test('a studio for work gets a floor plan zone and a desk', () => {
  const spec = parseDreamPrompt('I really want a studio for work');
  assert.equal(generatedPlan('single_family', spec).main.bedroom, 'Work Studio');
  assert.equal(customFeatures('single_family', spec)[0].id, 'desk');
});

test('0003: the Work Studio jump targets the west room even when five bedrooms are requested', () => {
  const design = interpretCustomPreferences(apply('Work studio with 5 bedrooms'));
  const plan = generatedPlan(design.house.id, design.spec);
  assert.equal(plan.main.bedroom, 'Work Studio');
  assert.deepEqual(plan.rooms.map(r => r.label), ['Bed 1', 'Bed 2', 'Bed 3', 'Bed 4', 'Bed 5']);
  assert.equal(customFeatures(design.house.id, design.spec).find(prop => prop.id === 'desk').x, roomCenter(design.house.id, 'bedroom'));
});

test('0004: an explicit townhouse takes priority and a work studio does not select a condo', () => {
  for (const text of ['Townhouse with a work studio', 'Work studio and a townhouse']) {
    assert.equal(preferredHouse(apply(text)), 'townhouse_loft');
    assert.equal(preferredHouse({ ...initialState(), custom: { house: text } }), 'townhouse_loft');
  }
  const mansion = reduce(initialState(), { type: 'select', selections: { house: 'mansion' } });
  assert.equal(preferredHouse(apply('A studio for work', 'house', mansion)), 'mansion');
  const apartment = interpretCustomPreferences(apply('Studio apartment'));
  assert.equal(apartment.house.id, 'condo');
  assert.equal(apartment.spec.rooms.some(r => r.id === 'studio'), false);
});

test('a treehouse requested after furniture still selects the loft shell', () => {
  for (const text of ['a piano and a treehouse', 'a piano and a tree house']) {
    const state = apply(text);
    assert.equal(preferredHouse(state), 'townhouse_loft');
    const design = interpretCustomPreferences(state);
    assert.equal(design.house.id, 'townhouse_loft');
    assert.equal(design.city.scene, 'forest');
    assert.deepEqual(design.spec.props.map(prop => prop.id), ['piano']);
  }
});

test('a residential description after "in a" is not interpreted as a city', () => {
  for (const text of ['I want to live in a 3 bedroom condo', 'I want to live in a three-bedroom condo']) {
    const { spec, house } = interpretCustomPreferences(apply(text));
    assert.equal(spec.city, '');
    assert.equal(spec.bedrooms, 3);
    assert.equal(house.id, 'condo');
  }
  assert.equal(parseDreamPrompt('I want to live in a cozy mansion').city, '');
  assert.equal(preferredHouse(apply('I want to live in a cozy mansion')), 'mansion');
  assert.equal(parseDreamPrompt('I want to live in an apartment in Kyoto').city, 'Kyoto');
  assert.equal(parseDreamPrompt('I want to live in a forest').city, 'a forest');
});

test('0005: city capture stops before room counts, colors, and features without commas', () => {
  const spec = parseDreamPrompt('condo in Kyoto five bedrooms lavender with a piano');
  assert.equal(spec.city, 'Kyoto');
  assert.equal(spec.bedrooms, 5);
  assert.equal(spec.tone, 'lavender');
  assert.deepEqual(spec.props.map(prop => prop.id), ['piano']);
  assert.equal(parseDreamPrompt('loft in Kyoto 5 bedrooms').city, 'Kyoto');
  assert.equal(parseDreamPrompt('loft in Kyoto 5 bedrooms').bedrooms, 5);
  assert.equal(parseDreamPrompt('loft in Kyoto lavender').city, 'Kyoto');
  assert.equal(parseDreamPrompt('loft in Kyoto piano').city, 'Kyoto');
});

test('0006: forest green sets a palette without replacing the city', () => {
  const prior = apply('Kyoto', 'city');
  const design = interpretCustomPreferences(apply('forest green', 'tone', prior));
  assert.equal(design.city.label, 'Kyoto');
  assert.equal(design.city.scene, 'temple');
  assert.equal(design.tone.label, 'forest green');
  assert.notDeepEqual(design.tone.colors, interpretCustomPreferences(prior).tone.colors);
  assert.equal(parseDreamPrompt('a loft with forest green').city, '');
  assert.equal(parseDreamPrompt('a loft in forest green').city, '');
  assert.equal(parseDreamPrompt('loft in Kyoto forest green').city, 'Kyoto');
  assert.equal(interpretCustomPreferences(apply('a loft overlooking a forest')).city.scene, 'forest');
});

test('0008: New York City and NYC use the built-in New York skyline', () => {
  for (const location of ['New York City', 'NYC']) {
    const city = interpretCustomPreferences(apply(`a condo in ${location}`)).city;
    assert.equal(city.id, 'new_york');
    assert.equal(city.label, location);
    assert.equal(city.scene, undefined);
    assert.equal(city.note, 'A Manhattan skyline above a green park.');
  }
});

test('0007: the requested pool occupies the balcony only, not an annex room', () => {
  const { house, spec } = interpretCustomPreferences(apply('a condo with a pool'));
  const floor = generatedPlan(house.id, spec);
  assert.equal(floor.rooms.some(room => room.id === 'pool' || room.label === 'Pool'), false);
  const pools = customFeatures(house.id, spec).filter(feature => feature.id === 'pool');
  assert.equal(pools.length, 1);
  const { depth, patio } = houses[house.id];
  assert.ok(pools[0].z + pools[0].d / 2 < -depth / 2);
  assert.ok(pools[0].z - pools[0].d / 2 > -depth / 2 - patio);
});

test('the floor plan lays out all requested bedrooms, bathrooms, and specialty rooms', () => {
  const spec = parseDreamPrompt('I want five bedrooms and five bathrooms in the house');
  assert.equal(spec.city, '');
  const { main, rooms } = generatedPlan('single_family', spec);
  const labels = [...Object.values(main), ...rooms.map(r => r.label)];
  assert.deepEqual(labels, ['Living Room', 'Kitchen', 'Bed 1', 'Bed 2', 'Bed 3', 'Bed 4', 'Bed 5',
    'Bath 1', 'Bath 2', 'Bath 3', 'Bath 4', 'Bath 5']);
  assert.equal(new Set(rooms.map(r => `${r.x},${r.z}`)).size, 9);
  const specialty = generatedPlan('condo', parseDreamPrompt('10 beds, two baths, a gym, library and music room'));
  assert.ok(specialty.rooms.some(r => r.label === 'Bed 10'));
  for (const name of ['Bath 2', 'Gym', 'Library', 'Music Room']) assert.ok(specialty.rooms.some(r => r.label === name));
});

test('multiple pets and furniture produce distinct procedural items', () => {
  const spec = parseDreamPrompt('A corgi, kitten, aquarium and bird with piano, fireplace and plants');
  assert.deepEqual(petPositions('single_family', spec).map(p => p.id), ['dog', 'cat', 'fish', 'bird']);
  assert.deepEqual(customFeatures('single_family', spec).map(p => p.id), ['piano', 'fireplace', 'plants', 'aquarium']);
});

test('custom colors stay bright, named scenes change the horizon, and unknown descriptions use a stable tint', () => {
  const base = interpretCustomPreferences(initialState());
  const tone = interpretCustomPreferences(apply('soft lavender & birch', 'tone')).tone;
  assert.equal(tone.label, 'soft lavender & birch');
  assert.notDeepEqual(tone.colors, base.tone.colors);
  assert.ok(tone.colors.every(hex => /^#[0-9a-f]{6}$/.test(hex)));
  assert.ok(tone.colors[0].slice(1).match(/../g).every(channel => parseInt(channel, 16) > 205));
  for (const [input, kind] of [['Ocean beach', 'coast'], ['Kyoto temples', 'temple'], ['Swiss Alps', 'mountain'], ['Paris', 'old-town']]) {
    const city = interpretCustomPreferences(apply(input, 'city')).city;
    assert.equal(city.scene, kind);
    assert.equal(city.label, input);
    assert.notDeepEqual(city.sky, base.city.sky);
  }
  const poetic = interpretCustomPreferences(apply('a ribbon of quiet'));
  assert.equal(poetic.house.label, 'a ribbon of quiet');
  assert.equal(poetic.house.id, base.house.id);
  assert.equal(poetic.city.id, base.city.id);
  assert.notEqual(poetic.tone.colors[3], base.tone.colors[3]);
  assert.deepEqual(poetic, interpretCustomPreferences(apply('a ribbon of quiet')));
});

test('state sanitizes custom text, survives JSON round trips, clears on reset, and resets pose for a new shell', () => {
  const state = apply('  a \n\t\x00' + '🌿'.repeat(140));
  assert.equal(Array.from(state.custom.note).length, CUSTOM_LIMIT);
  assert.ok(state.custom.note.startsWith('a 🌿'));
  assert.deepEqual(JSON.parse(JSON.stringify(state)).custom, state.custom);
  assert.deepEqual(reduce(state, { type: 'reset' }).custom, { house: '', city: '', tone: '', note: '' });
  const studio = apply('a Parisian penthouse', 'house', { ...initialState(), position: { x: 1, z: 0 } });
  assert.equal(interpretCustomPreferences(studio).house.id, 'condo');
  assert.equal(studio.position, null);
});

test('voice preserves free-form additions and typing does not claim camera keys', () => {
  assert.deepEqual(interpretTranscript('Mansion in Tokyo'), { selections: { house: 'mansion', city: 'tokyo' }, useCustom: false });
  assert.equal(interpretTranscript('a mansion in Tokyo with a piano').useCustom, true);
  assert.equal(interpretTranscript('a studio for work').useCustom, true);
  for (const target of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { isContentEditable: true }]) assert.equal(isEditingText(target), true);
  assert.equal(isEditingText({ tagName: 'BUTTON' }), false);
});
