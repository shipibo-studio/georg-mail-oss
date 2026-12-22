import { describe, expect, test } from "vitest";
import { classifySensitive } from "../../src/worker/email/sensitive-mail";

const email = (subject: string | null, text: string | null = null, links: string[] = []) =>
  classifySensitive({ subject, text, links: links.map((url) => ({ url, isVerification: true })) });

describe("password resets", () => {
  test.each([
    ["Reset your password", null],
    ["Password reset request", null],
    ["Forgot your password?", null],
    ["Account recovery", null],
    [null, "We received a request to reset the password for your account. Use this code: 482913."],
    ["Restablece tu contraseña", null],
    ["Recuperación de contraseña", null],
    ["¿Olvidaste tu contraseña?", null],
    [null, "Recibimos una solicitud de cambio de contraseña para tu cuenta."],
    ["Redefinir sua senha", null],
    ["Recuperação de senha", null],
    ["Esqueceu a senha?", null],
    ["RESET  YOUR\nPASSWORD", null],
  ])("%s / %s", (subject, text) => {
    expect(email(subject, text)).toBe("password_reset");
  });

  test("the main link alone gives a reset away, whatever the words say", () => {
    expect(email("Your link", "Click below.", ["https://app.test/users/password/reset?token=abc"])).toBe(
      "password_reset",
    );
    expect(email("Hi", null, ["https://app.test/forgot-password/abc"])).toBe("password_reset");
    expect(email("Hi", null, ["https://app.test/account/recover?t=1"])).toBe("password_reset");
  });

  test("a reset link in a footer does not count, and a broken link is ignored", () => {
    const footer = classifySensitive({
      subject: "Your code",
      text: "Your code is 123456.",
      links: [{ url: "https://app.test/forgot-password", isVerification: false }],
    });
    expect(footer).toBeNull();
    expect(email("Your code", "Your code is 123456.", ["not a url"])).toBeNull();
  });
});

describe("account security notices", () => {
  test.each([
    ["Security alert", null],
    ["New sign-in to your account", null],
    ["New login from Chrome on Mac", null],
    [null, "A new device signed in to your account."],
    [null, "You signed in from a new device."],
    ["Unusual activity on your account", null],
    ["Your password was changed", null],
    [null, "Two-factor authentication has been disabled on your account."],
    [null, "Your email address has been changed."],
    ["Confirm your email change", null],
    ["Alerta de seguridad", null],
    ["Nuevo inicio de sesión en tu cuenta", null],
    ["Actividad sospechosa", null],
    [null, "Tu contraseña fue cambiada."],
    ["Alerta de segurança", null],
    ["Novo login na sua conta", null],
    ["Atividade incomum", null],
    [null, "Sua senha foi alterada."],
  ])("%s / %s", (subject, text) => {
    expect(email(subject, text)).toBe("account_security");
  });
});

describe("everything else is not sensitive", () => {
  test.each([
    ["Verify your email", "Your verification code is 123456."],
    ["Confirm your email address", "Click the link to finish signing up."],
    ["Your login code", "Use 482913 to sign in. If you didn't request this, reset your password."],
    ["Your sign-in link", "Click to sign in. If this wasn't you, you can change your password in settings."],
    ["Your new login code", "Use 112233."],
    ["Tu código de verificación", "Usa 123456. Si no solicitaste este código, restablece tu contraseña."],
    ["Seu código de verificação", "Use 123456. Se não foi você, redefina sua senha."],
    ["Welcome to Acme", "Thanks for signing up. You can change your password at any time."],
    ["Weekly digest", "Here is what happened this week."],
    [null, null],
  ])("%s / %s", (subject, text) => {
    expect(email(subject, text)).toBeNull();
  });

  test("only the opening of a long text is read", () => {
    expect(email("Newsletter", `${"news ".repeat(1_200)} reset your password`)).toBeNull();
  });
});
