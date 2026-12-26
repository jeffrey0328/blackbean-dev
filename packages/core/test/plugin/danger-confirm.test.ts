import { describe, expect, test } from "bun:test"
import { DangerConfirmPlugin } from "@opencode/core/plugin/danger-confirm"

describe("dangerous shell commands", () => {
  test.each([
    "rm file",
    "echo ok && rm -rf folder",
    "git push origin --force-with-lease",
    "git -C repo push -f origin main",
    "git push origin +main",
    "git clean -fd",
    "git reset --hard",
    "git push origin --delete branch",
    "echo $(rm file)",
    "bash -c 'rm file'",
    "powershell -Command 'Remove-Item file'",
    "cmd /c 'del file'",
  ])("requires confirmation for %s", (command) => {
    expect(DangerConfirmPlugin.dangerous(command, "bash")).toBe(true)
  })

  test.each(["git status", "git push origin main", "git clean -nd", "echo hello", "echo rm", "bun test", "python --version", "node --version", "bash -c 'echo rm'"])("allows ordinary command %s", (command) => {
    expect(DangerConfirmPlugin.dangerous(command, "bash")).toBe(false)
  })

  test.each(["Remove-Item -LiteralPath 'file'", "del /f file", "Write-Output ok; Remove-Item file", "git push --force"])("recognizes PowerShell command %s", (command) => {
    expect(DangerConfirmPlugin.dangerous(command, "powershell")).toBe(true)
  })

  test.each(["Write-Output rm", "bun test", "python --version", "git status", "git push origin main"])("allows ordinary PowerShell command %s", (command) => {
    expect(DangerConfirmPlugin.dangerous(command, "powershell")).toBe(false)
  })
})
