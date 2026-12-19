const apiHost = typeof window !== 'undefined' && window.location ? window.location.hostname : 'localhost';

export const environment = {
  production: true,
  backendUrl: `http://${apiHost}:9001/api`,
  keyLocalStorageBasket: 'basket_item',
  keySaveUser: 'user_token'
};
