import {
  getAttachmentsByRequest,
  uploadAttachment,
  deleteAttachment,
  uploadAvatar,
} from "./attachments";
import { api } from "@/lib/axios";

jest.mock("@/lib/axios", () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

const mockAttachment = {
  id: "att-1",
  filename: "foto.jpg",
  mimeType: "image/jpeg",
  size: 1024,
};

describe("getAttachmentsByRequest", () => {
  beforeEach(() => jest.clearAllMocks());

  it("busca anexos de uma solicitação", async () => {
    mockedApi.get.mockResolvedValueOnce({ data: [mockAttachment] });

    const result = await getAttachmentsByRequest("req-1");

    expect(mockedApi.get).toHaveBeenCalledWith("/attachments/by-request/req-1");
    expect(result).toEqual([mockAttachment]);
  });
});

describe("uploadAttachment", () => {
  beforeEach(() => jest.clearAllMocks());

  it("envia o arquivo via FormData", async () => {
    mockedApi.post.mockResolvedValueOnce({ data: mockAttachment });
    const file = new File(["bytes"], "foto.jpg", { type: "image/jpeg" });

    const result = await uploadAttachment("req-1", file, "PHOTO");

    expect(mockedApi.post).toHaveBeenCalledTimes(1);
    const [url, body] = mockedApi.post.mock.calls[0] as [
      string,
      FormData,
    ];
    expect(url).toBe("/attachments");
    expect(body.get("file")).toBe(file);
    expect(body.get("requestId")).toBe("req-1");
    expect(body.get("type")).toBe("PHOTO");
    expect(result).toEqual(mockAttachment);
  });
});

describe("deleteAttachment", () => {
  beforeEach(() => jest.clearAllMocks());

  it("exclui um anexo", async () => {
    mockedApi.delete.mockResolvedValueOnce({ data: {} });

    await deleteAttachment("att-1");

    expect(mockedApi.delete).toHaveBeenCalledWith("/attachments/att-1");
  });
});

describe("uploadAvatar", () => {
  beforeEach(() => jest.clearAllMocks());

  it("envia o avatar via PATCH /users/me/avatar", async () => {
    mockedApi.patch.mockResolvedValueOnce({
      data: { id: "user-1", avatarUrl: "https://x/avatar.png" },
    });
    const file = new File(["bytes"], "avatar.png", { type: "image/png" });

    const result = await uploadAvatar(file);

    expect(mockedApi.patch).toHaveBeenCalledTimes(1);
    const [url, body] = mockedApi.patch.mock.calls[0] as [string, FormData];
    expect(url).toBe("/users/me/avatar");
    expect(body.get("file")).toBe(file);
    expect(result.avatarUrl).toBe("https://x/avatar.png");
  });
});
