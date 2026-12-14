jest.mock('axios', () => ({
  create: ({ baseURL }) => {
    let request;
    return {
      interceptors: { request: { use: fn => { request = fn; } }, response: { use: () => {} } },
      route: url => request({ baseURL, url, headers: {} }),
    };
  },
}));

const manager = { role:'global_admin', sessionToken:'test' };
const original = process.env.REACT_APP_LOCAL_MANAGER_PRODUCTION;
afterEach(() => {
  if (original === undefined) delete process.env.REACT_APP_LOCAL_MANAGER_PRODUCTION;
  else process.env.REACT_APP_LOCAL_MANAGER_PRODUCTION = original;
  jest.restoreAllMocks();
  jest.resetModules();
  sessionStorage.clear();
});

beforeEach(() => {
  const location = window.location;
  jest.spyOn(window, 'location', 'get').mockImplementation(() => ({
    origin:'http://localhost:3000', hostname:'localhost', protocol:'http:', pathname:location.pathname,
  }));
});

function load(enabled) {
  process.env.REACT_APP_LOCAL_MANAGER_PRODUCTION = String(enabled);
  window.history.replaceState(null, '', '/global-manager');
  return { api:require('./setupAxios').default, auth:require('./auth/webSession') };
}

test('explicit local manager mode scopes login, private data and logout to the deployed API', () => {
  const { api, auth } = load(true);
  expect(api.route('/api/auth/admin-login').baseURL).toBe('https://api.voltapizza.com');
  auth.storeSession(manager);
  for (const path of ['/api/myorders/summary','/api/auth/session']) {
    expect(api.route(path)).toMatchObject({baseURL:'https://api.voltapizza.com', headers:{Authorization:'Bearer test'}});
  }
  expect(api.route('https://example.org/').headers.Authorization).toBeUndefined();
  for (const path of ['/backoffice/a','/pos/a/b','/mycrushpizza','/global-manager-alt']) {
    window.history.replaceState(null, '', path);
    expect(api.route('/api/auth/session')).toMatchObject({baseURL:'http://localhost:8080', headers:{}});
    expect(api.route('/api/auth/session').headers.Authorization).toBeUndefined();
  }
});

test('returning to local mode never restores a production manager session', () => {
  load(true).auth.storeSession(manager);
  jest.resetModules();
  const { api, auth } = load(false);
  expect(auth.readSavedSession(manager)).toBeNull();
  expect(api.route('/api/auth/admin-login').baseURL).toBe('http://localhost:8080');
});
