import { useState, type FormEvent } from "react";
import { adminLogin } from "@/api/admin";
import { AppError } from "@/api/http";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";

interface AdminLoginProps {
  onLogin: () => void;
}

export function AdminLogin({ onLogin }: AdminLoginProps) {
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await adminLogin(password);
      onLogin();
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.message : "로그인하지 못했습니다.",
      );
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center gap-4 p-5"
    >
      <h1 className="font-display text-2xl">관리자 페이지</h1>
      <label htmlFor="admin-password" className="text-sm font-medium">
        비밀번호
      </label>
      <Input
        id="admin-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={event => setPassword(event.target.value)}
        aria-invalid={!!errorMessage}
        aria-describedby="admin-login-help"
      />
      <p id="admin-login-help" role="status" className="text-sm break-keep">
        {errorMessage ? (
          <span className="text-destructive">{errorMessage}</span>
        ) : (
          <span className="text-muted-foreground">
            로그인한 브라우저는 개발자 기기로 표시되어 통계에서 빠집니다.
          </span>
        )}
      </p>
      <Button type="submit" disabled={!password}>
        들어가기
      </Button>
    </form>
  );
}
