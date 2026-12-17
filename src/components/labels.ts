// Every fixed option the pages show, in the reader's language: one map per
// option list (src/lib/record-kinds.ts, src/lib/place-kinds.ts, the roles the
// edit form edits). Each map is a Record over the list's type, so an option
// added without its label fails the type check here.
import type { AuthProvider } from '~/lib/auth-providers';
import type { GazetteerKind } from '~/lib/gazetteer';
import type { CoordinateStatus, PlaceKind } from '~/lib/place-kinds';
import type {
  BaptismLocation,
  RecordKind,
  RecordStatus,
  Sex,
  SourceLanguage,
} from '~/lib/record-kinds';
import type { EditedRole } from '~/lib/record-people';
import type { SourceProgress } from '~/lib/source-filters';
import type { UserRole } from '~/lib/user-roles';
import type { PersonaRole } from '~/server/database/schema';
import { m } from '~/paraglide/messages.js';

type Labels<T extends string> = Record<T, () => string>;

export const recordKindLabels: Labels<RecordKind> = {
  baptisms: m.records_kind_baptisms,
  marriages: m.records_kind_marriages,
  deaths: m.records_kind_deaths,
  households: m.records_kind_households,
  taxpayers: m.records_kind_taxpayers,
};

/** What a record's own date is, by its kind. */
export const recordDateLabels: Labels<RecordKind> = {
  baptisms: m.records_col_baptised,
  marriages: m.records_col_married,
  deaths: m.records_col_died,
  households: m.records_col_list_date,
  taxpayers: m.records_col_list_date,
};

export const sourceLanguageLabels: Labels<SourceLanguage> = {
  ru: m.source_language_ru,
  fi: m.source_language_fi,
  sv: m.source_language_sv,
  de: m.source_language_de,
  et: m.source_language_et,
  la: m.source_language_la,
};

/** How far a source is transcribed, as the sources list's filter names it. */
export const sourceProgressLabels: Labels<SourceProgress> = {
  'not-started': m.sources_progress_not_started,
  started: m.sources_progress_started,
  done: m.sources_progress_done,
  'no-photos': m.sources_no_photos,
};

export const recordStatusLabels: Labels<RecordStatus> = {
  ok: m.record_edit_status_ok,
  lost: m.record_edit_status_lost,
  illegible: m.record_edit_status_illegible,
};

export const baptismLocationLabels: Labels<BaptismLocation> = {
  pastorate: m.record_edit_location_pastorate,
  church: m.record_edit_location_church,
  chapel: m.record_edit_location_chapel,
  village: m.record_edit_location_village,
  home: m.record_edit_location_home,
  other: m.record_edit_location_other,
};

export const sexLabels: Labels<Sex> = {
  male: m.record_edit_sex_male,
  female: m.record_edit_sex_female,
};

export const editedRoleLabels: Labels<EditedRole> = {
  child: m.records_col_child,
  father: m.records_col_father,
  mother: m.records_col_mother,
  groom: m.records_col_groom,
  bride: m.records_col_bride,
  deceased: m.records_col_deceased,
};

/** Every role a mention can have, as the person page names it. */
export const personaRoleLabels: Labels<PersonaRole> = {
  ...editedRoleLabels,
  lay_baptizer: m.person_role_lay_baptizer,
  member: m.person_role_member,
  taxpayer: m.person_role_taxpayer,
};

export const placeKindLabels: Labels<PlaceKind> = {
  village: m.place_kind_village,
  manor: m.place_kind_manor,
  town: m.place_kind_town,
  other: m.place_kind_other,
};

export const coordinateStatusLabels: Labels<CoordinateStatus> = {
  verified: m.place_status_verified,
  approximate: m.place_status_approximate,
  unknown: m.place_status_unknown,
};

// What a settlement the locality search found is (OpenStreetMap's place=*).
export const gazetteerKindLabels: Labels<GazetteerKind> = {
  city: m.gazetteer_kind_city,
  town: m.gazetteer_kind_town,
  village: m.gazetteer_kind_village,
  hamlet: m.gazetteer_kind_hamlet,
  farm: m.gazetteer_kind_farm,
  isolated_dwelling: m.gazetteer_kind_isolated_dwelling,
  neighbourhood: m.gazetteer_kind_neighbourhood,
  locality: m.gazetteer_kind_locality,
  allotments: m.gazetteer_kind_allotments,
  settlement: m.gazetteer_kind_settlement,
};

// Brand names, the same in every language.
export const authProviderLabels: Labels<AuthProvider> = {
  google: () => 'Google',
  vk: () => 'VK',
  github: () => 'GitHub',
};

// The sign-in buttons: a message each, since Finnish inflects the name.
export const signInContinueLabels: Labels<AuthProvider> = {
  google: m.sign_in_continue_google,
  vk: m.sign_in_continue_vk,
  github: m.sign_in_continue_github,
};

export const userRoleLabels: Labels<UserRole> = {
  user: m.user_role_user,
  admin: m.user_role_admin,
};

/** What each role may do, under its label in the role dialog. */
export const userRoleTexts: Labels<UserRole> = {
  user: m.user_role_user_text,
  admin: m.user_role_admin_text,
};
