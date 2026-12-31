import { StateBlock } from "@/components/ui/primitives";
import type { ContractCatalogKind } from "@/lib/contract-catalogs";
import { catalogTitles } from "@/lib/contract-catalog-editor";
import { catalogBase, catalogResultFields, catalogSections } from "@/lib/contract-catalog-import";
import { catalogImportHistory, catalogImportDetail, previousCatalogMapping } from "@/lib/contract-catalog-transfer-actions";
import { PersonnelSettingsWorkspaceShell } from "./personnel-settings-workspace-shell";
import { GradeDetail, GradeHistory } from "./salary-grade-io";
import { CatalogTransfer, ContractCatalogImport } from "./contract-catalog-transfer";
import catalog from "./minimum-wage-regions.module.css";
import css from "./salary-grade-io.module.css";
import layout from "./contract-settings.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

type Props = { kind: ContractCatalogKind; view: "import" | "history" | "detail"; id?: string };

async function CatalogContent({ kind, view, id }: Props) {
  if (view === "import") return <ContractCatalogImport kind={kind} previous={await previousCatalogMapping(kind)}/>;
  if (view === "history") {
    const result = await catalogImportHistory(kind);
    return result.ok ? <GradeHistory items={result.data.items} base={catalogBase(kind)} contractCatalog/>
      : <StateBlock tone="error" title="Không tải được lịch sử import">{result.error}</StateBlock>;
  }
  const historyLink = <a href={catalogBase(kind) + "/importhistories"}>Xem lịch sử import {catalogTitles[kind].toLocaleLowerCase("vi")}</a>;
  if (!id) return <StateBlock title="Chọn một lần import để xem chi tiết">{historyLink}</StateBlock>;
  const result = await catalogImportDetail(kind, id);
  return result.ok ? <GradeDetail contractCatalog={kind} record={result.data} fields={catalogResultFields(kind, result.data.fields)}/>
    : <StateBlock tone="error" title="Không tải được chi tiết import">{result.error}<br/>{historyLink}</StateBlock>;
}

export function ContractCatalogIO({ kind, view, id }: Props) {
  const title = view === "import" ? "Import " + catalogTitles[kind].toLocaleLowerCase("vi")
    : (view === "history" ? "Lịch sử import " : "Chi tiết import ") + catalogTitles[kind];
  return <PersonnelSettingsWorkspaceShell activeItem={catalogSections[kind]} searchAction={catalogBase(kind)}>
    <section data-contract-catalog={kind} className={catalog.panel + " " + css.panel + " " + layout.contract} aria-label={title}>
      <header className={catalog.toolbar + " " + css.toolbar}>
        <h2>{title}</h2>
        <ToolbarMenu className={css.actions}><CatalogTransfer kind={kind}/></ToolbarMenu>
      </header>
      <div className={view === "detail" ? css.detail : css.content}>
        <CatalogContent kind={kind} view={view} id={id}/>
      </div>
    </section>
  </PersonnelSettingsWorkspaceShell>;
}
