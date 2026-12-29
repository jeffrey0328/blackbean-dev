import { TextInput } from "@opencode/ui/text-input"
import { Index, type JSX } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { CUSTOM_PROVIDER_THINKING_LEVELS, type CustomProviderThinkingLevel } from "./custom-form-machine"
import { ModelContextSlider } from "./model-context-slider"

const THINKING_LABEL = {
  none: "model.thinking.level.none",
  low: "model.thinking.level.low",
  medium: "model.thinking.level.medium",
  high: "model.thinking.level.high",
  xhigh: "model.thinking.level.xhigh",
  max: "model.thinking.level.max",
} as const satisfies Record<CustomProviderThinkingLevel, string>

/** One model's parameters. With `readOnly` they are only shown: the text can be selected and nothing can be changed. */
export function ModelCard(props: {
  id: string
  name: string
  context: string
  levels: readonly string[]
  /** What the context and thinking controls call this model. */
  title: string
  readOnly?: boolean
  disabled?: boolean
  invalid?: boolean
  /** Sits beside the ID and name, such as a delete button. */
  action?: JSX.Element
  /** Provider-specific settings, between the names and the context. */
  children?: JSX.Element
  error?: JSX.Element
  onID?: (value: string) => void
  onName?: (value: string) => void
  onContext?: (value: string) => void
  onLevel?: (level: CustomProviderThinkingLevel) => void
}) {
  const language = useLanguage()

  return (
    <div class="settings-custom-provider-model-row" data-readonly={props.readOnly ? "" : undefined}>
      <div class="settings-custom-provider-model-fields">
        <div class="settings-custom-provider-config-field">
          <span>{language.t("settings.providers.custom.models.id.placeholder")}</span>
          <TextInput
            class="!w-full"
            appearance="large"
            value={props.id}
            placeholder={language.t("settings.providers.custom.models.id.placeholder")}
            aria-label={language.t("settings.providers.custom.models.id.placeholder")}
            readOnly={props.readOnly}
            disabled={props.disabled}
            invalid={props.invalid}
            autocomplete="off"
            spellcheck={false}
            onInput={(event) => props.onID?.(event.currentTarget.value)}
          />
        </div>
        <div class="settings-custom-provider-config-field">
          <span>{language.t("settings.providers.custom.models.name.placeholder")}</span>
          <TextInput
            class="!w-full"
            appearance="large"
            value={props.name}
            placeholder={language.t("settings.providers.custom.models.name.placeholder")}
            aria-label={language.t("settings.providers.custom.models.name.placeholder")}
            readOnly={props.readOnly}
            disabled={props.disabled}
            autocomplete="off"
            spellcheck={false}
            onInput={(event) => props.onName?.(event.currentTarget.value)}
          />
        </div>
        {props.action}
      </div>
      {props.children}
      <div class="settings-custom-provider-context">
        <ModelContextSlider
          value={props.context}
          label={language.t("settings.providers.custom.models.context.aria", { model: props.title })}
          readOnly={props.readOnly}
          disabled={!!props.disabled}
          onInput={(value) => props.onContext?.(value)}
        />
      </div>
      <div
        class="settings-custom-provider-levels"
        role="group"
        aria-label={language.t("settings.providers.custom.models.thinking.aria", { model: props.title })}
      >
        <span>{language.t("settings.providers.custom.models.thinking.label")}</span>
        <Index each={CUSTOM_PROVIDER_THINKING_LEVELS.filter((level) => level !== "none")}>
          {(level) => (
            <label>
              <input
                type="checkbox"
                class="size-3.5"
                value={level()}
                checked={props.levels.includes(level())}
                disabled={props.disabled}
                // A disabled checkbox is drawn too faint to read, so a read-only one only refuses the click.
                aria-disabled={props.readOnly ? true : undefined}
                tabindex={props.readOnly ? -1 : undefined}
                onClick={(event) => props.readOnly && event.preventDefault()}
                onChange={() => props.onLevel?.(level())}
              />
              {language.t(THINKING_LABEL[level()])}
            </label>
          )}
        </Index>
      </div>
      {props.error}
    </div>
  )
}
