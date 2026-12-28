import { Extension } from "@tiptap/core";
import { mailFormats, payrollButtons, payrollUrl } from "./mail-library";

export const MailFormatting = Extension.create({
  name: "mailFormatting",
  addGlobalAttributes() {
    return [
      { types: ["paragraph", "heading"], styles: mailFormats },
      { types: ["link"], styles: payrollButtons },
    ].map(({ types, styles }) => ({
      types,
      attributes: {
        mailFormat: {
          default: null,
          keepOnSplit: false,
          parseHTML: (element: HTMLElement) => element.dataset.mailFormat ?? null,
          renderHTML: (attrs: Record<string, unknown>) => {
            const key = attrs.mailFormat;
            if (
              typeof key !== "string" ||
              !Object.hasOwn(styles, key) ||
              (styles === payrollButtons && attrs.href !== payrollUrl)
            )
              return {};
            return { "data-mail-format": key, style: (styles as Record<string, string>)[key] };
          },
        },
      },
    }));
  },
});
