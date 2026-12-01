"use server";

import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { signIn } from "@/lib/auth";
import { createWorkspaceForUser } from "@/lib/services/workspaces";
import { clientIpFromHeaders, rateLimit } from "@/lib/utils/rateLimit";
import { signInSchema, signUpSchema } from "@/lib/validation/schemas";

const TOO_MANY_ATTEMPTS =
  "Too many attempts. Please wait a minute and try again.";

export type AuthState = { error?: string } | null;

export async function signUpAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const ip = clientIpFromHeaders(await headers());
  if (!rateLimit(`signup:${ip}`, 5, 60_000).ok) {
    return { error: TOO_MANY_ATTEMPTS };
  }

  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: "Enter a name, valid email and password (min 8 chars)." };
  }

  const { name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { error: "That email is already registered." };

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, passwordHash },
  });
  await createWorkspaceForUser(user.id, `${name}'s Workspace`);

  try {
    await signIn("credentials", { email, password, redirectTo: "/dashboard" });
  } catch (error) {
    if (error instanceof AuthError) return { error: "Could not sign you in." };
    throw error;
  }
  return null;
}

export async function signInAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const ip = clientIpFromHeaders(await headers());
  // Limit per client IP to blunt brute-force guessing; the credentials
  // provider still does the actual verification.
  if (!rateLimit(`signin:${ip}`, 10, 60_000).ok) {
    return { error: TOO_MANY_ATTEMPTS };
  }

  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter a valid email and password." };

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Invalid email or password." };
    }
    throw error;
  }
  return null;
}
