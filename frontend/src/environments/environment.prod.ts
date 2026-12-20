const apiHost = typeof window !== 'undefined' && window.location ? window.location.hostname : 'localhost';
const isHttps = typeof window !== 'undefined' && window.location ? window.location.protocol === 'https:' : false;

export const environment = {
  production: true,
  // On HTTPS (local secure proxy for camera access) the API and images are served same-origin.
  backendUrl: isHttps ? `${window.location.origin}/api` : `http://${apiHost}:9001/api`,
  keyLocalStorageBasket: 'basket_item',
  keySaveUser: 'user_token'
};
