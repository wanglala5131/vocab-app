// ng serve 和 ng build --configuration development 用這個檔案
// 開發伺服器把 /api 轉給 localhost:3000（proxy.conf.json），跟正式環境一樣是同一個網址
export const environment = {
  apiUrl: '/api',
};
