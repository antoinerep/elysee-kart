/** Textes du panneau « Commandes tactiles » (regroupés pour la traduction). */
import { t } from '../i18n';

export const TOUCH_TEXT = {
  yes: t('mob.yes'),
  no: t('mob.no'),
  auto: t('touch.panel.auto'),
  steerSens: t('touch.panel.steer'),
  soft: t('mob.soft'),
  medium: t('mob.mid'),
  strong: t('mob.strong'),
  gyro: t('touch.panel.gyro'),
  gyroAsk: t('touch.panel.gyroAsk'),
  gyroSens: t('touch.panel.gyroSens'),
  calib: t('touch.panel.calib'),
  calibDo: t('touch.panel.calibDo'),
  calibDone: t('touch.panel.calibDone'),
  size: t('touch.panel.size'),
  sizes: [t('touch.size.0'), t('touch.size.1'), t('touch.size.2')],
  height: t('touch.panel.height'),
  heights: [t('touch.h.0'), t('touch.h.1'), t('touch.h.2')],
  hand: t('touch.panel.hand'),
  rightHanded: t('touch.panel.right'),
  leftHanded: t('touch.panel.left'),
  minimap: t('touch.panel.map'),
  shown: t('touch.panel.shown'),
  hidden: t('touch.panel.hidden'),
} as const;
