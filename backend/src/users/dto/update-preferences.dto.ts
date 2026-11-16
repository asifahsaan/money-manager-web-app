import { IsIn } from 'class-validator';

export const HOME_SCREENS = ['overview', 'split'] as const;
export type HomeScreen = (typeof HOME_SCREENS)[number];

export class UpdatePreferencesDto {
  /** Which part of the app opens first after sign-in */
  @IsIn(HOME_SCREENS)
  homeScreen: HomeScreen;
}
