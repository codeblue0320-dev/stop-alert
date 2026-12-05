const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * 앱 화면이 잠금화면 위에 뜨고 화면을 켤 수 있게 한다.
 * 하차 알림이 화면이 꺼진 상태에서 전체화면으로 나오려면 필요하다.
 */
module.exports = function withLockScreenActivity(config) {
  return withAndroidManifest(config, (modConfig) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(modConfig.modResults);
    activity.$['android:showWhenLocked'] = 'true';
    activity.$['android:turnScreenOn'] = 'true';
    return modConfig;
  });
};
