import type { IconName } from "../ui/Icon";
import { TYPES } from "../form/defaults";
import type { Q } from "../form/types";
import { getTypeLabel } from "../preferences";
import type { Locale } from "../i18n-types";

const TYPE_ICONS: Record<Q["type"], IconName> = {
  short: "text",
  long: "paragraph",
  one: "radio",
  many: "checkbox",
  select: "dropdown",
  scale: "scale",
  stars: "starline",
  email: "mail",
  date: "calendar",
  time: "clock",
  file: "upload",
  grid: "grid",
  gridm: "gridm",
  phone: "text",
  url: "external",
  number: "scale",
  nps: "starline",
  consent: "checkbox",
  signature: "text",
  daterange: "calendar",
  section: "section",
};

export const getTypeOptions = (locale: Locale) =>
  (Object.keys(TYPES) as Q["type"][]).map((value) => ({
    value,
    label: getTypeLabel(value, locale),
    icon: TYPE_ICONS[value],
  }));
