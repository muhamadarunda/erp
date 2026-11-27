"use server";

import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import { loginSchema, userSchema } from "@/lib/validations/schemas";
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
} from "@/lib/auth/session";
import { UserRole } from "@/lib/constants";
import { revalidatePath } from "next/cache";

export async function loginAction(input: { email: string; password: string }) {
  try {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.errors[0]?.message || "Data login tidak valid",
      };
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase().trim() },
    });

    if (!user) {
      return {
        success: false,
        error: "Email atau password tidak sesuai.",
      };
    }

    if (!user.isActive) {
      return {
        success: false,
        error: "Akun ini telah dinonaktifkan. Hubungi Administrator.",
      };
    }

    const validPassword = await bcrypt.compare(
      parsed.data.password,
      user.passwordHash
    );
    if (!validPassword) {
      return {
        success: false,
        error: "Email atau password tidak sesuai.",
      };
    }

    await setSessionCookie({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
    });

    return {
      success: true,
      role: user.role,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Terjadi kesalahan saat login.",
    };
  }
}

export async function logoutAction() {
  await clearSessionCookie();
  return { success: true };
}

export async function saveUserAction(
  input: {
    id?: string;
    name: string;
    email: string;
    role: UserRole;
    password?: string;
    isActive: boolean;
  }
) {
  try {
    await requireAuth(["ADMIN"]);
    const parsed = userSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.errors[0]?.message || "Data user tidak valid.",
      };
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing && existing.id !== input.id) {
      return {
        success: false,
        error: `Email ${email} sudah terdaftar pada pengguna lain.`,
      };
    }

    if (input.id) {
      const updateData: {
        name: string;
        email: string;
        role: string;
        isActive: boolean;
        passwordHash?: string;
      } = {
        name: parsed.data.name,
        email,
        role: parsed.data.role,
        isActive: parsed.data.isActive,
      };
      if (parsed.data.password && parsed.data.password.trim().length >= 4) {
        updateData.passwordHash = await bcrypt.hash(parsed.data.password.trim(), 10);
      }
      await prisma.user.update({
        where: { id: input.id },
        data: updateData,
      });
    } else {
      const rawPassword =
        parsed.data.password && parsed.data.password.trim().length >= 4
          ? parsed.data.password.trim()
          : "demo123";
      const passwordHash = await bcrypt.hash(rawPassword, 10);
      await prisma.user.create({
        data: {
          name: parsed.data.name,
          email,
          role: parsed.data.role,
          isActive: parsed.data.isActive,
          passwordHash,
        },
      });
    }

    revalidatePath("/users");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan data pengguna.",
    };
  }
}
