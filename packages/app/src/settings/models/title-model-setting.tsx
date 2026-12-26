import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Icon } from "@opencode/ui/icon"
import { Slash } from "@opencode/ui/slash"
import { createMemo, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useModels } from "@/providers/models/models"
import { useServer } from "@/runtime/server/current"
import { SettingsRow } from "@/settings/row"
import { SettingsServerDataScope } from "@/settings/server-scope"
import { DialogSelectModel } from "@/providers/models/select-dialog"
import { LocationProvider } from "@/workspaces/location"
import { createTitleModelController, createTitleModelSelection, parseTitleModelRef } from "./title-model"

export function TitleModelSetting(props: { directory?: string }) {
  const dialog = useDialog()
  const language = useLanguage()
  const models = useModels()
  const server = useServer()
  const titleModel = createTitleModelController()
  const titleModelSelection = createTitleModelSelection(models, titleModel)

  const parsedTitleModel = createMemo(() => parseTitleModelRef(titleModel.current()))

  const selectedTitleModel = createMemo(() => {
    const ref = parsedTitleModel()

    return ref ? models.find({ providerID: ref.providerID, modelID: ref.modelID }) : undefined
  })

  const titleModelLabel = createMemo(() => {
    const raw = titleModel.current()

    if (!raw) return language.t("settings.models.titleModel.automatic")
    const item = selectedTitleModel()

    return item ? item.name : raw
  })

  const openTitleModelPicker = () => {
    void dialog.push(() => (
      <SettingsServerDataScope server={server.conn} directory={props.directory}>
        <LocationProvider directory={props.directory ?? ""}>
          <DialogSelectModel model={titleModelSelection} selectVariant />
        </LocationProvider>
      </SettingsServerDataScope>
    ))
  }

  return (
    <SettingsRow
      title={language.t("settings.models.titleModel.title")}
      description={language.t("settings.models.titleModel.description")}
    >
      <div class="settings-models-title-control">
        <Show when={titleModel.current()}>
          <Button size="normal" variant="ghost-muted" onClick={() => titleModel.select("")}>
            {language.t("common.reset")}
          </Button>
        </Show>
        <Button
          data-action="settings-title-model"
          size="normal"
          variant="ghost-muted"
          aria-label={language.t("settings.models.titleModel.title")}
          onClick={openTitleModelPicker}
        >
          <span class="flex min-w-0 items-center whitespace-nowrap leading-4">
            <Show when={selectedTitleModel()}>
              {(item) => (
                <>
                  <bdi class="min-w-0 shrink-[2] truncate text-v2-text-text-faint">{item().provider.name}</bdi>
                  <Slash />
                  <span class="sr-only">{" / "}</span>
                </>
              )}
            </Show>
            <bdi class="min-w-0 truncate">{titleModelLabel()}</bdi>
          </span>
          <Show when={selectedTitleModel() && parsedTitleModel()?.variant}>
            {(variant) => <span class="text-v2-text-text-faint capitalize">{variant()}</span>}
          </Show>
          <Icon name="chevron-down" />
        </Button>
      </div>
    </SettingsRow>
  )
}
