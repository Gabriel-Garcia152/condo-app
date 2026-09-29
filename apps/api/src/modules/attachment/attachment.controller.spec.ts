import { Test, TestingModule } from '@nestjs/testing';
import { AttachmentController } from './attachment.controller';
import { AttachmentService } from './attachment.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CondominiumRole } from '@condo-app/shared-types';

const mockAttachmentService = {
  create: jest.fn().mockResolvedValue({
    id: 'att1',
    url: 'http://example.com/test.jpg',
    type: 'ISSUE_EVIDENCE',
    originalName: 'photo.jpg',
    mimeType: 'image/jpeg',
    size: 1024,
    uploadedAt: new Date(),
    requestId: 'req1',
  }),
  findByRequest: jest.fn().mockResolvedValue([]),
  remove: jest.fn(),
};

const mockUser = {
  id: 'user1',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo1',
};

describe('AttachmentController', () => {
  let controller: AttachmentController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AttachmentController],
      providers: [
        { provide: AttachmentService, useValue: mockAttachmentService },
      ],
    })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AttachmentController>(AttachmentController);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create with correct params', async () => {
      const mockFile = {
        buffer: Buffer.from('test'),
        originalname: 'photo.jpg',
        mimetype: 'image/jpeg',
        size: 1024,
      } as Express.Multer.File;

      const result = await controller.create(
        mockFile,
        { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
        mockUser,
      );

      expect(mockAttachmentService.create).toHaveBeenCalledWith(
        { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
        mockFile,
        mockUser,
      );
      expect(result.id).toEqual('att1');
    });
  });

  describe('findByRequest', () => {
    it('should return attachments for a request', async () => {
      const result = await controller.findByRequest('req1', mockUser);
      expect(mockAttachmentService.findByRequest).toHaveBeenCalledWith(
        'req1',
        mockUser,
      );
      expect(result).toEqual([]);
    });
  });

  describe('remove', () => {
    it('should call service.remove', async () => {
      await controller.remove('att1', mockUser);
      expect(mockAttachmentService.remove).toHaveBeenCalledWith(
        'att1',
        mockUser,
      );
    });
  });
});
