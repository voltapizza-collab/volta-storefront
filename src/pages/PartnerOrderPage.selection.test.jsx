import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import PartnerOrderPage from './PartnerOrderPage';
import StoreGate from '../components/StoreGate';
import api from '../services/api';
const mockNavigate = jest.fn();
let mockPartnerSlug = 'test';
const mockLocation = { state: null };
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate, useLocation: () => mockLocation, useParams: () => ({ partnerSlug: mockPartnerSlug }) }), { virtual: true });
jest.mock('../services/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../utils/seo', () => ({ buildPartnerSeo: () => ({}), usePublicSeo: () => {} }));
jest.mock('../components/Storefront/OrderPortalTransition', () => () => <p>Cargando</p>);
jest.mock('../assets/logo/pizza.svg', () => ({ __esModule: true, ReactComponent: () => null }));
const ourense = { id: 1, slug: 'ary', storeName: 'Plaza de Ary', city: 'Ourense', address: 'Plaza de Ary 1', active: true, acceptingOrders: true };
const vigo = { ...ourense, id: 2, slug: 'vigo', city: 'Vigo', storeName: 'Vigo demo', address: 'Calle Vigo 2' };
const second = { ...ourense, id: 3, slug: 'centro', storeName: 'Centro', address: 'Calle Centro 3' };
beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); mockLocation.state = null; mockPartnerSlug = 'test'; });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });
async function show(stores, state = null) {
  mockLocation.state = state;
  api.get.mockResolvedValue({ slug: 'test', name: 'Test', stores });
  render(<PartnerOrderPage />);
  await act(async () => { jest.advanceTimersByTime(1000); });
}
const pickup = () => fireEvent.click(screen.getByRole('button', { name: /Recoger En tienda/ }));

describe('delivery address autocomplete', () => {
  const originalKey = process.env.REACT_APP_GOOGLE_KEY;
  const originalGoogle = window.google;
  const submit = () => screen.getByRole('button', { name: 'Confirmar dirección' });
  let street, placeChanged;
  beforeEach(async () => {
    process.env.REACT_APP_GOOGLE_KEY = 'test';
    window.google = { maps: { places: { Autocomplete: class {
      addListener(name, callback) {
        if (name === 'place_changed') placeChanged = callback;
        return { remove: jest.fn() };
      }
      getPlace() {
        return { place_id: 'chosen-1', formatted_address: 'Calle Mayor 1, Vigo', geometry: { location: { lat: () => 42.24, lng: () => -8.72 } } };
      }
    } } } };
    await show([ourense, vigo], { orderTrail: 'change-service', currentStoreSlug: 'vigo', checkoutResume: { items: [] } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Enviar a casa/ })));
    street = screen.getByPlaceholderText('Busca tu dirección');
    fireEvent.change(street, { target: { value: 'Calle Mayor' } });
  });
  afterEach(() => {
    window.google = originalGoogle;
    if (originalKey === undefined) delete process.env.REACT_APP_GOOGLE_KEY;
    else process.env.REACT_APP_GOOGLE_KEY = originalKey;
  });

  test('Enter selects a highlighted suggestion, then one confirmation sends the resolved address to the cart store', async () => {
    const list = document.createElement('div');
    list.className = 'pac-container';
    const option = list.appendChild(document.createElement('div'));
    option.className = 'pac-item-selected';
    option.getClientRects = () => [{}];
    document.body.appendChild(list);
    try {
      expect(fireEvent.keyDown(street, { key: 'Enter' })).toBe(false);
    } finally { list.remove(); }
    expect(submit()).toBeDisabled();
    fireEvent.submit(street.form);
    expect(api.post).not.toHaveBeenCalled();
    act(() => placeChanged());
    expect(street).toHaveValue('Calle Mayor 1, Vigo');
    expect(submit()).toBeEnabled();
    expect(api.post).not.toHaveBeenCalled();
    api.post.mockResolvedValueOnce({ withinRange: true, nearestStore: vigo, deliveryFee: 2.5 });
    await act(async () => fireEvent.click(submit()));
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/partners/test/delivery/resolve', {
      address: 'Calle Mayor 1, Vigo', formattedAddress: 'Calle Mayor 1, Vigo', placeId: 'chosen-1',
      coords: { lat: 42.24, lng: -8.72 }, storeSlug: 'vigo',
    });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  test('a different server address requires confirmation and only verified coordinates follow the cart', async () => {
    act(() => placeChanged());
    const address = 'Calle Mayor 1, 36201 Vigo';
    const coords = {lat: 42.241, lng: -8.721};
    const destinationProof = {expires: 12345, signature: 'proof'};
    api.post.mockResolvedValueOnce({withinRange:false,status:'confirm_address',formattedAddress:address,coords});
    await act(async () => fireEvent.click(submit()));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText(address)).toBeInTheDocument();
    api.post.mockResolvedValueOnce({withinRange:true,nearestStore:vigo,coords,destinationProof});
    await act(async () => fireEvent.click(screen.getByRole('button',{name:'Usar esta dirección'})));
    expect(api.post).toHaveBeenLastCalledWith('/partners/test/delivery/resolve',expect.objectContaining({address,placeId:'chosen-1'}));
    expect(JSON.parse(sessionStorage.getItem('volta_storefront_delivery_selection'))).toMatchObject({
      deliveryAddress:address,deliveryResolution:{coords,destinationProof}
    });
  });

  test('editing a selected address clears its coordinates and manual Enter still permits submission', async () => {
    act(() => placeChanged());
    fireEvent.change(street, { target: { value: 'Otra calle 5' } });
    expect(fireEvent.keyDown(street, { key: 'Enter' })).toBe(true);
    api.post.mockResolvedValueOnce({ withinRange: false, coverageDistanceAvailable: false });
    await act(async () => fireEvent.submit(street.form));
    expect(api.post.mock.calls[0][1]).not.toHaveProperty('placeId');
    expect(api.post).toHaveBeenCalledWith('/partners/test/delivery/resolve',
      expect.objectContaining({ address: 'Otra calle 5', formattedAddress: 'Otra calle 5', coords: null, storeSlug: 'vigo' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Revisa la calle y la ciudad/);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  const manual = { withinRange: false, coverageDistanceAvailable: false, canSuggestAddress: true };
  const proposal = { formatted_address: 'Calle Mayor 1, Vigo', types:['street_address'],
    geometry: { location: { lat: () => 42.24, lng: () => -8.72 } } };
  function mockLookup(results = [proposal]) {
    const geocode = jest.fn((request, done) => done(results, 'OK'));
    window.google.maps.Geocoder = class { geocode = geocode; };
    return geocode;
  }

  test('ENT-05B a typed match requires confirmation and keeps the optional unit and cart branch', async () => {
    const geocode = mockLookup();
    fireEvent.change(street, {target:{value:'Calle Mayor 1 Vigo'}});
    fireEvent.change(screen.getByPlaceholderText('1B, bajo, casa azul...'), {target:{value:'2B'}});
    api.post.mockResolvedValueOnce(manual);
    await act(async () => fireEvent.click(submit()));
    expect(geocode).toHaveBeenCalledTimes(1);
    expect(screen.getByText('¿Es esta tu dirección?')).toBeVisible();
    const accept = screen.getByRole('button', {name:'Usar esta dirección'});
    expect(accept).toHaveAccessibleDescription(/Calle Mayor 1, Vigo/);
    fireEvent.submit(street.form);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
    api.post.mockResolvedValueOnce({withinRange:true, nearestStore:vigo, deliveryFee:2.5});
    await act(async () => fireEvent.click(accept));
    expect(api.post).toHaveBeenLastCalledWith('/partners/test/delivery/resolve', {
      address: proposal.formatted_address, formattedAddress: proposal.formatted_address,
      coords:{lat:42.24,lng:-8.72}, storeSlug:'vigo',
    });
    expect(mockNavigate).toHaveBeenCalledWith('/test/vigo',expect.objectContaining({state:expect.objectContaining({
      deliveryAddress:proposal.formatted_address,deliveryAddressLine2:'2B', serviceMode:'delivery',
    })}));
  });

  test('ENT-05B editing the street removes the suggestion and never reuses coordinates', async () => {
    mockLookup();
    api.post.mockResolvedValueOnce(manual);
    await act(async () => fireEvent.click(submit()));
    expect(screen.getByText('Usar esta dirección')).toBeVisible();
    fireEvent.change(street, {target:{value:'Otra calle 3'}});
    expect(screen.queryByText('Usar esta dirección')).toBeNull();
    api.post.mockResolvedValueOnce({withinRange:false,status:'store_unavailable'});
    await act(async () => fireEvent.click(submit()));
    expect(api.post).toHaveBeenLastCalledWith('/partners/test/delivery/resolve',
      expect.objectContaining({address:'Otra calle 3',coords:null}));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('ENT-05B a confirmed address still needs server approval and never retries a rejection', async () => {
    const geocode=mockLookup();
    api.post.mockResolvedValueOnce(manual).mockResolvedValueOnce({withinRange:false,nearestStore:vigo,coverageDistanceAvailable:true});
    await act(async () => fireEvent.click(submit()));
    await act(async () => fireEvent.click(screen.getByText('Usar esta dirección')));
    expect(screen.getByRole('alert')).toHaveTextContent(/fuera del área/);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(geocode).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('volta_storefront_delivery_selection')).toBeNull();
  });

  test('ENT-05B an accepted manual entry never starts a browser lookup', async () => {
    const geocode=mockLookup();
    api.post.mockResolvedValueOnce({withinRange:true,nearestStore:vigo,deliveryFee:0});
    await act(async () => fireEvent.click(submit()));
    expect(geocode).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  test('ENT-05B multiple matches keep the entered text and ask for the street and city', async () => {
    mockLookup([proposal,proposal]);
    api.post.mockResolvedValueOnce(manual);
    await act(async () => fireEvent.click(submit()));
    expect(screen.queryByText('Usar esta dirección')).toBeNull();
    expect(street).toHaveValue('Calle Mayor');
    expect(screen.getByRole('alert')).toHaveTextContent(/Revisa la calle y la ciudad/);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('a stalled selection releases the field without submitting an incomplete address', () => {
    street.setAttribute('aria-activedescendant', 'suggestion');
    fireEvent.keyDown(street, { key: 'Enter' });
    expect(submit()).toBeDisabled();
    act(() => jest.advanceTimersByTime(9000));
    expect(submit()).toBeEnabled();
    expect(street).not.toHaveAttribute('readonly');
    expect(screen.getByRole('alert')).toHaveTextContent(/Vuelve a elegir/);
    expect(api.post).not.toHaveBeenCalled();
  });
});

test('switching partners clears the address and ignores the old delivery response', async () => {
  api.get.mockResolvedValue({ slug: 'test', name: 'Test', stores: [ourense] });
  const view = render(<PartnerOrderPage />);
  await act(async () => { jest.advanceTimersByTime(1000); });
  fireEvent.click(screen.getByRole('button', { name: /Enviar a casa/ }));
  fireEvent.change(screen.getByPlaceholderText('Busca tu dirección'), { target: { value: 'Dirección A 1' } });
  fireEvent.change(screen.getByPlaceholderText('1B, bajo, casa azul...'), { target: { value: '2B' } });
  let finish;
  api.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección' }));
  expect(finish).toBeDefined();
  mockPartnerSlug = 'other';
  api.get.mockResolvedValue({ slug: 'other', name: 'Other', stores: [vigo] });
  view.rerender(<PartnerOrderPage />);
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Enviar a casa/ }));
  expect(screen.getByPlaceholderText('Busca tu dirección')).toHaveValue('');
  expect(screen.getByPlaceholderText('1B, bajo, casa azul...')).toHaveValue('');
  await act(async () => finish({ withinRange: true, nearestStore: ourense, deliveryFee: 3 }));
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('volta_storefront_delivery_selection')).toBeNull();
  api.post.mockReset();
});

test.each([ourense, vigo])('city $city with one store enters immediately without a store list', async store => {
  localStorage.setItem('volta-pickup-stores:test', '["ary"]');
  await show([ourense, vigo]); pickup();
  expect(within(screen.getByRole('dialog')).queryByText('Plaza de Ary')).not.toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).queryByText('Vigo demo')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: new RegExp(store.city) }));
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith(`/test/${store.slug}`, expect.objectContaining({ state: expect.objectContaining({ serviceMode: 'pickup', pickupOrigin: 'chosen', storeName: store.storeName }) }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
test('multiple stores show names and addresses only after selecting their city; closing does not reopen', async () => {
  await show([ourense, second, vigo]); pickup();
  fireEvent.click(screen.getByRole('button', { name: /Ourense/ }));
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(screen.getByText('Plaza de Ary 1')).toBeInTheDocument();
  expect(screen.getByText('Calle Centro 3')).toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).queryByText('Vigo demo')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  pickup();
  expect(within(screen.getByRole('dialog')).queryByText('Plaza de Ary')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Ourense/ }));
  fireEvent.click(screen.getByRole('button', { name: /Ver carta Centro/ }));
  expect(mockNavigate.mock.calls[0][0]).toBe('/test/centro');
});
test('a single city skips city selection and missing-city stores remain reachable', async () => {
  await show([ourense, { ...second, city: ' OURENSE ' }]); pickup();
  expect(screen.queryByText('Ciudades disponibles')).not.toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).getByText('Plaza de Ary')).toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).getByText('Centro')).toBeInTheDocument();
});
test('stores without a city have their own reachable choice', async () => {
  await show([ourense, { ...vigo, city: '' }]); pickup();
  fireEvent.click(screen.getByRole('button', { name: /Otras tiendas/ }));
  expect(mockNavigate.mock.calls[0][0]).toBe('/test/vigo');
});
test('return from delivery with one pickup store skips the modal and clears delivery context', async () => {
  sessionStorage.setItem('volta_storefront_delivery_selection', '{}');
  await show([ourense], { startServiceMode: 'pickup' });
  expect(mockNavigate.mock.calls[0][0]).toBe('/test/ary');
  expect(mockNavigate.mock.calls[0][1].replace).toBe(true);
  expect(mockNavigate.mock.calls[0][1].state.pickupOrigin).toBe('chosen');
  expect(sessionStorage.getItem('volta_storefront_delivery_selection')).toBeNull();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
test('continuing when pickup is the only service is not an explicit service choice', async () => {
  await show([{ ...ourense, deliveryEnabled:false }]);
  fireEvent.click(screen.getByRole('button', { name:'Continuar' }));
  expect(mockNavigate.mock.calls[0][1].state.pickupOrigin).toBe('automatic');
});
test.each(['paused', 'outside_hours'])('single-store gate keeps %s available and ignores disabled stores', orderStatus => {
  render(<StoreGate partner={{ slug: 'test', name: 'Test', stores: [{ ...ourense, orderStatus }, { ...vigo, active: false }] }} />);
  fireEvent.click(screen.getByRole('button', { name: /Ver carta|Elegir tienda/ }));
  expect(mockNavigate.mock.calls[0][0]).toBe('/test/ary');
  expect(mockNavigate.mock.calls[0][1].state.pickupOrigin).toBe('automatic');
});
test('single delivery-only store still asks for coverage and never forces pickup', async () => {
  api.get.mockResolvedValueOnce({ serviceOpen:true, acceptingOrders:true });
  render(<StoreGate partner={{ slug: 'test', name: 'Test', stores: [{ ...ourense, pickupEnabled: false }] }} />);
  fireEvent.click(await screen.findByRole('button', { name: /Pedir en línea/ }));
  expect(mockNavigate).toHaveBeenCalledWith('/test/order', expect.objectContaining({ state: expect.objectContaining({ startServiceMode: 'delivery' }) }));
});
test('no eligible stores and errors do not navigate; loading gate is disabled', async () => {
  await show([{ ...ourense, acceptingOrders: false }]);
  expect(screen.getByText('Cerrado')).toBeInTheDocument();
  expect(mockNavigate).not.toHaveBeenCalled();
  render(<StoreGate loading partner={{ slug: 'test', stores: [ourense] }} />);
  expect(screen.getByRole('button', { name: /Ver carta|Elegir tienda/ })).toBeDisabled();
});
test('failed or unfinished partner loading cannot open selection', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  api.get.mockRejectedValue(new Error('offline'));
  render(<PartnerOrderPage />);
  expect(screen.queryByRole('button', { name: /Recoger/ })).not.toBeInTheDocument();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(screen.getByText('Restaurante no encontrado')).toBeInTheDocument();
  expect(mockNavigate).not.toHaveBeenCalled();
});
test.each(['', '   ', '  2A  '])('delivery accepts optional supplement %j but still requires an address and coverage', async supplement => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await show([ourense, vigo]);
  fireEvent.click(screen.getByRole('button', { name: /Enviar a casa/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección' }));
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByPlaceholderText('Busca tu dirección'), { target: { value: 'Calle 1' } });
  const supplementInput = screen.getByRole('textbox', { name: 'Piso, puerta o casa (opcional)' });
  expect(supplementInput).not.toBeRequired();
  fireEvent.change(supplementInput, { target: { value: supplement } });
  api.post.mockResolvedValue({ withinRange: false });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección' })); });
  expect(mockNavigate).not.toHaveBeenCalled();
  api.post.mockResolvedValue({ withinRange: true, nearestStore: vigo, deliveryFee: 3 });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección' })); });
  expect(mockNavigate).toHaveBeenCalledWith('/test/vigo', expect.objectContaining({ state: expect.objectContaining({ serviceMode: 'delivery', deliveryAddress: 'Calle 1', deliveryAddressLine2: supplement.trim() }) }));
  expect(JSON.parse(sessionStorage.getItem('volta_storefront_delivery_selection'))).toEqual(expect.objectContaining({ partnerSlug: 'test', storeSlug: 'vigo', deliveryAddressLine2: supplement.trim() }));
});

test('changing mode in a closed store never redirects to another open store and preserves the cart on return', async () => {
  const checkoutResume = { items: [{ pizzaId: 41, subtotal: 10.99 }], couponCode: 'DELIVERY_FREE' };
  await show([ourense, { ...vigo, acceptingOrders: false }], {
    orderTrail: 'change-service', currentStoreSlug: 'vigo', startServiceMode: 'delivery',
    returnToStorePath: '/test/vigo', checkoutResume,
  });
  expect(screen.getByText('Tienda cerrada')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Enviar a casa/ })).not.toBeInTheDocument();
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Volver al carrito' }));
  expect(mockNavigate).toHaveBeenCalledWith('/test/vigo', expect.objectContaining({ state: expect.objectContaining({ checkoutResume }) }));
});

test('a paused branch keeps its cart and does not redirect to an open branch', async () => {
  await show([ourense, { ...vigo, orderStatus: 'paused', operationsPaused: true }], {
    orderTrail: 'change-service', currentStoreSlug: 'vigo', checkoutResume: { items: [] },
  });
  expect(screen.getByText('Pizzería en pausa')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Volver al carrito' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Enviar a casa/ })).toBeNull();
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('delivery from an existing cart is scoped to its store and rejects a different branch response', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await show([ourense, { ...vigo, orderStatus: 'outside_hours' }], {
    orderTrail: 'change-service', currentStoreSlug: 'vigo', checkoutResume: { items: [] },
  });
  fireEvent.click(screen.getByRole('button', { name: /Enviar a casa/ }));
  fireEvent.change(screen.getByPlaceholderText('Busca tu dirección'), { target: { value: 'Calle Vigo 2' } });
  api.post.mockResolvedValue({ withinRange: true, nearestStore: ourense });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección' })));
  expect(api.post).toHaveBeenCalledWith('/partners/test/delivery/resolve', expect.objectContaining({ storeSlug: 'vigo' }));
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(screen.getAllByText(/Tu pedido sigue en esta tienda/).length).toBeGreaterThan(0);
  api.post.mockResolvedValue({ withinRange: true, nearestStore: vigo, deliveryFee: 2.5 });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirmar dirección' })));
  expect(mockNavigate.mock.calls[0][0]).toBe('/test/vigo');
});

test('delivery from the entry screen attaches fast Places to the first visible input after the welcome transition', async () => {
  const previous = window.google;
  const previousKey = process.env.REACT_APP_GOOGLE_KEY;
  const Autocomplete = jest.fn(() => ({ addListener: () => ({ remove: jest.fn() }) }));
  process.env.REACT_APP_GOOGLE_KEY = 'test';
  window.google = { maps: { places: { Autocomplete } } };
  try {
    mockLocation.state = { startServiceMode: 'delivery', currentStoreSlug: 'ary' };
    api.get.mockResolvedValue({ slug: 'test', name: 'Test', stores: [ourense] });
    await act(async () => { render(<PartnerOrderPage />); });
    expect(screen.queryByPlaceholderText('Busca tu dirección')).toBeNull();
    await act(async () => { jest.advanceTimersByTime(950); });
    const address = screen.getByPlaceholderText('Busca tu dirección');
    expect(Autocomplete).toHaveBeenCalledTimes(1);
    expect(Autocomplete).toHaveBeenCalledWith(address, expect.any(Object));
    expect(screen.getByText('Escribe la calle y la ciudad o elige una sugerencia')).toBeInTheDocument();
  } finally {
    window.google = previous;
    if (previousKey === undefined) delete process.env.REACT_APP_GOOGLE_KEY;
    else process.env.REACT_APP_GOOGLE_KEY = previousKey;
  }
});

const reviewState = () => ({
  orderTrail: 'change-service', currentStoreSlug: 'vigo', currentServiceMode: 'delivery',
  startServiceMode: 'delivery', reviewDelivery: true, returnToStorePath: '/test/vigo',
  currentSelection: {partnerSlug:'test', storeSlug:'vigo', serviceMode:'delivery',
    deliveryAddress:'Rúa Vella 1', deliveryAddressLine2:'3B',
    deliveryResolution:{coords:{lat:42,lng:-8}, deliveryFee:2.5}},
  checkoutResume: {sourcePartnerSlug:'test',sourceStoreSlug:'vigo',items:[{pizzaId:25}],
    open:true,couponCode:'TEST',paymentMode:'cash',scheduledFor:'2027-01-03T17:15:00Z'},
});

test('ENT-07 corrects the saved text without stale coordinates and returns the cart with the new quote', async()=>{
  const state=reviewState();
  await show([ourense,vigo],state);
  const input=screen.getByPlaceholderText('Busca tu dirección');
  expect(input).toHaveValue('Rúa Vella 1');
  expect(screen.getByPlaceholderText('1B, bajo, casa azul...')).toHaveValue('3B');
  expect(api.post).not.toHaveBeenCalled();
  api.post.mockResolvedValueOnce({withinRange:false,coverageDistanceAvailable:false,geocodingReason:'ADDRESS_NOT_PRECISE'});
  const confirm=()=>act(async()=>fireEvent.click(screen.getByRole('button',{name:'Confirmar dirección'})));
  await confirm();
  expect(screen.getByRole('alert')).toHaveTextContent(/Revisa la calle/);
  expect(api.post).toHaveBeenCalledWith('/partners/test/delivery/resolve',expect.objectContaining({coords:null,storeSlug:'vigo'}));
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.change(input,{target:{value:'Rúa Nova 8'}});
  const fresh={withinRange:true,nearestStore:vigo,deliveryFee:4.75,coords:{lat:42.25,lng:-8.70}};
  api.post.mockResolvedValueOnce(fresh);
  await confirm();
  expect(mockNavigate).toHaveBeenCalledWith('/test/vigo',{replace:true,state:expect.objectContaining({
    deliveryAddress:'Rúa Nova 8',deliveryAddressLine2:'3B',deliveryResolution:fresh,checkoutResume:state.checkoutResume,
  })});
  expect(mockNavigate.mock.calls[0][1].state.checkoutResume.modeChange).toBeUndefined();
  expect(api.post).toHaveBeenCalledTimes(2);
});

test('ENT-07 cancellation returns to the original cart and does not offer a different store for pickup',async()=>{
  const state=reviewState();
  await show([ourense,{...vigo,pickupEnabled:false}],state);
  expect(screen.queryByRole('button',{name:'Recoger'})).not.toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText('Busca tu dirección'),{target:{value:'sin confirmar'}});
  fireEvent.click(screen.getByRole('button',{name:'Cerrar'}));
  expect(mockNavigate).toHaveBeenCalledWith('/test/vigo',{replace:true,state:{...state.currentSelection,checkoutResume:state.checkoutResume}});
  expect(api.post).not.toHaveBeenCalled();
});

test.each(['partnerSlug','storeSlug'])('ENT-07 does not expose a foreign address for another %s',async field=>{
  const state=reviewState();
  state.currentSelection[field]='other';
  await show([ourense,vigo],state);
  expect(screen.getByPlaceholderText('Busca tu dirección')).toHaveValue('');
  expect(screen.getByPlaceholderText('1B, bajo, casa azul...')).toHaveValue('');
});

test('ENT-07 ignores a cart from another branch on return',async()=>{
  const state=reviewState();
  state.checkoutResume.sourceStoreSlug='other';
  await show([ourense,vigo],state);
  expect(screen.getByPlaceholderText('Busca tu dirección')).toHaveValue('');
  fireEvent.click(screen.getByRole('button',{name:'Cerrar'}));
  expect(mockNavigate).toHaveBeenCalledWith('/test');
});

test('ENT-07 explicit pickup keeps the same store and registers the confirmed switch',async()=>{
  const state={...reviewState(),startServiceMode:'pickup'};
  await show([ourense,vigo],state);
  expect(mockNavigate).toHaveBeenCalledWith('/test/vigo',{replace:true,state:expect.objectContaining({
    serviceMode:'pickup',pickupOrigin:'chosen',deliveryAddress:'',deliveryAddressLine2:'',
    checkoutResume:{...state.checkoutResume,modeChange:'from_delivery'},
  })});
  expect(api.post).not.toHaveBeenCalled();
});
