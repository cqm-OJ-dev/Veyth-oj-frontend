import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Register from "./Register";
import { LanguageProvider } from "../context/languageContext";
import { generateVerificationCode, sendVerificationEmail } from "../services/emailVerificationService";

jest.mock("axios", () => ({
  post: jest.fn()
}));
jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn()
}), { virtual: true });
jest.mock("../services/authService", () => ({
  API_BASE: "https://api.example.com"
}));
jest.mock("../services/emailVerificationService", () => ({
  generateVerificationCode: jest.fn(),
  sendVerificationEmail: jest.fn()
}));

const axios = require("axios");
const originalEmailVerificationSetting = process.env.REACT_APP_EMAIL_VERIFICATION_ENABLED;

describe("Register", () => {
  beforeEach(() => {
    window.localStorage.setItem("veyth-language", "zh");
    process.env.REACT_APP_EMAIL_VERIFICATION_ENABLED = "true";
    generateVerificationCode.mockReturnValue("Ab12Cd");
    sendVerificationEmail.mockResolvedValue({ status: 200 });
    axios.post.mockResolvedValue({ status: 201 });
  });

  afterEach(() => {
    jest.clearAllMocks();
    window.localStorage.removeItem("veyth-language");
    if (originalEmailVerificationSetting === undefined) {
      delete process.env.REACT_APP_EMAIL_VERIFICATION_ENABLED;
    } else {
      process.env.REACT_APP_EMAIL_VERIFICATION_ENABLED = originalEmailVerificationSetting;
    }
  });

  const renderRegister = () => render(
    <LanguageProvider>
      <Register />
    </LanguageProvider>
  );

  test("sends a code directly and registers only after the entered code matches", async () => {
    renderRegister();

    fireEvent.change(screen.getByPlaceholderText("用户名"), {
      target: { value: "test-user" }
    });
    fireEvent.change(screen.getByPlaceholderText("邮箱"), {
      target: { value: "user@example.com" }
    });
    fireEvent.click(screen.getByRole("button", { name: "发送验证码" }));

    await waitFor(() => {
      expect(sendVerificationEmail).toHaveBeenCalledWith("user@example.com", "Ab12Cd");
    });
    expect(await screen.findByText(/验证码发送较慢，请耐心等待1~2分钟/)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("密码"), {
      target: { value: "password" }
    });
    fireEvent.change(screen.getByPlaceholderText("确认密码"), {
      target: { value: "password" }
    });
    fireEvent.submit(screen.getByRole("button", { name: "注册" }).closest("form"));

    expect(await screen.findByText("请输入邮箱验证码。")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText("邮箱验证码"), {
      target: { value: "wrong1" }
    });
    fireEvent.submit(screen.getByRole("button", { name: "注册" }).closest("form"));

    expect(await screen.findByText("邮箱验证码不正确，请重新输入。")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText("邮箱验证码"), {
      target: { value: "Ab12Cd" }
    });
    fireEvent.submit(screen.getByRole("button", { name: "注册" }).closest("form"));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        "https://api.example.com/api/auth/register/",
        {
          username: "test-user",
          email: "user@example.com",
          password: "password"
        },
        { headers: { "Content-Type": "application/json" } }
      );
    });
  });

  test("does not register before a verification code is sent", async () => {
    renderRegister();
    fireEvent.change(screen.getByPlaceholderText("邮箱"), {
      target: { value: "user@example.com" }
    });
    fireEvent.change(screen.getByPlaceholderText("密码"), {
      target: { value: "password" }
    });
    fireEvent.change(screen.getByPlaceholderText("确认密码"), {
      target: { value: "password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "注册" }));

    expect(await screen.findByText("请输入邮箱验证码。")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  test("does not register when the entered code does not match the emailed code", async () => {
    renderRegister();
    fireEvent.change(screen.getByPlaceholderText("邮箱"), {
      target: { value: "user@example.com" }
    });
    fireEvent.click(screen.getByRole("button", { name: "发送验证码" }));
    await waitFor(() => expect(sendVerificationEmail).toHaveBeenCalledWith("user@example.com", "Ab12Cd"));
    fireEvent.change(screen.getByPlaceholderText("邮箱验证码"), {
      target: { value: "wrong1" }
    });
    fireEvent.click(screen.getByRole("button", { name: "注册" }));
    expect(await screen.findByText("邮箱验证码不正确，请重新输入。")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  test("skips the frontend email verification flow when the environment flag is false", async () => {
    process.env.REACT_APP_EMAIL_VERIFICATION_ENABLED = "false";
    renderRegister();

    expect(screen.queryByPlaceholderText("邮箱验证码")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "发送验证码" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("用户名"), {
      target: { value: "test-user" }
    });
    fireEvent.change(screen.getByPlaceholderText("邮箱"), {
      target: { value: "user@example.com" }
    });
    fireEvent.change(screen.getByPlaceholderText("密码"), {
      target: { value: "password" }
    });
    fireEvent.change(screen.getByPlaceholderText("确认密码"), {
      target: { value: "password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "注册" }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        "https://api.example.com/api/auth/register/",
        {
          username: "test-user",
          email: "user@example.com",
          password: "password"
        },
        { headers: { "Content-Type": "application/json" } }
      );
    });
    expect(sendVerificationEmail).not.toHaveBeenCalled();
    expect(generateVerificationCode).not.toHaveBeenCalled();
  });
});
