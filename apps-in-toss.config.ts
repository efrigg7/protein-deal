import { defineConfig } from '@apps-in-toss/web-framework/config';

// SDK 3.x 설정 파일 (구 granite.config.ts)
// - appName 은 앱인토스 콘솔에 등록한 값과 같아야 하며 절대 바꾸지 않는다.
// - displayName "단백질 저당 특가" 는 SDK 3.x부터 콘솔에서 관리한다(설정 파일에는 없음).
export default defineConfig({
  appName: 'protein-deal',
  brand: {
    primaryColor: '#3182F6',
  },
  permissions: [],
  webView: {
    pullToRefreshEnabled: false,
    allowsBackForwardNavigationGestures: false,
  },
  webBundleDir: 'dist',
});
