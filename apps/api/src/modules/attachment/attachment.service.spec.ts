import { Test, TestingModule } from '@nestjs/testing';
import { AttachmentService } from './attachment.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageServiceFacade } from '../storage/storage.service';
import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
  ServiceArea,
} from '@condo-app/shared-types';

const mockPrismaService = {
  request: { findUnique: jest.fn() },
  attachment: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    delete: jest.fn(),
  },
  condominiumRestriction: { findMany: jest.fn() },
};

const mockStorageService = {
  upload: jest.fn(),
  delete: jest.fn(),
};

const mockRequest = {
  id: 'req1',
  title: 'Teste',
  description: 'Desc',
  area: 'HYDRAULIC',
  status: 'OPEN',
  createdAt: new Date(),
  updatedAt: new Date(),
  requesterId: 'user1',
  condominiumId: 'condo1',
};

const adminUser = {
  id: 'admin1',
  role: GlobalRole.PLATFORM_ADMIN,
  condominiumId: 'condo1',
};

const syndicUser = {
  id: 'syndic1',
  role: CondominiumRole.SYNDIC,
  condominiumId: 'condo1',
  membershipStatus: MembershipStatus.APPROVED,
};

const workerUser = {
  id: 'worker1',
  role: GlobalRole.WORKER,
  condominiumId: null,
  trade: ServiceArea.HYDRAULIC,
};

const mockFile = {
  buffer: Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46,
  ]),
  originalname: 'photo.jpg',
  mimetype: 'image/jpeg',
  size: 1024,
} as Express.Multer.File;

describe('AttachmentService', () => {
  let service: AttachmentService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttachmentService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: StorageServiceFacade, useValue: mockStorageService },
      ],
    }).compile();

    service = module.get<AttachmentService>(AttachmentService);
    jest.clearAllMocks();
    mockPrismaService.condominiumRestriction.findMany.mockResolvedValue([]);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create an attachment for ADMIN', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);
      mockStorageService.upload.mockResolvedValue({
        url: 'http://example.com/test.jpg',
        key: 'requests/test.jpg',
      });
      mockPrismaService.attachment.create.mockResolvedValue({
        id: 'att1',
        url: 'http://example.com/test.jpg',
        type: 'ISSUE_EVIDENCE',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/test.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
      });

      const result = await service.create(
        { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
        mockFile,
        adminUser,
      );

      expect(result.url).toEqual('/api/attachments/att1/content');
      expect(result.originalName).toEqual('photo.jpg');
      expect(mockStorageService.upload).toHaveBeenCalled();
    });

    it('should throw NotFoundException if request does not exist', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(null);

      await expect(
        service.create(
          { type: 'ISSUE_EVIDENCE', requestId: 'nonexistent' },
          mockFile,
          adminUser,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for mismatched condominium', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        condominiumId: 'other_condo',
      });

      await expect(
        service.create(
          { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
          mockFile,
          syndicUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException if file signature is invalid', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);
      const invalidFile = {
        ...mockFile,
        buffer: Buffer.from('not-an-image'),
      };

      await expect(
        service.create(
          { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
          invalidFile,
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ForbiddenException if resident tries to add attachment to another users request', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        requesterId: 'other_user',
      });

      const residentUser = {
        id: 'resident1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await expect(
        service.create(
          { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
          mockFile,
          residentUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if resident tries to add attachment to a non-open request', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        requesterId: 'resident1',
        status: 'IN_PROGRESS',
      });

      const residentUser = {
        id: 'resident1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await expect(
        service.create(
          { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
          mockFile,
          residentUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow a RESIDENT to attach ISSUE_EVIDENCE to own open request', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);
      mockStorageService.upload.mockResolvedValue({
        url: 'http://example.com/evidence.jpg',
        key: 'requests/evidence.jpg',
      });
      mockPrismaService.attachment.create.mockResolvedValue({
        id: 'att2',
        url: 'http://example.com/evidence.jpg',
        type: 'ISSUE_EVIDENCE',
        originalName: 'evidence.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/evidence.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
      });

      const residentOwner = {
        id: 'user1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      const result = await service.create(
        { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
        mockFile,
        residentOwner,
      );

      expect(result.type).toEqual('ISSUE_EVIDENCE');
    });

    it('should throw ForbiddenException for a RESIDENT with pending membership', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);

      const pendingResident = {
        id: 'user1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.PENDING,
      };

      await expect(
        service.create(
          { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
          mockFile,
          pendingResident,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if resident tries to attach a non-evidence type', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);

      const residentOwner = {
        id: 'user1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await expect(
        service.create(
          { type: 'BUDGET_DOC', requestId: 'req1' },
          mockFile,
          residentOwner,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow a WORKER to attach BUDGET_DOC while quoting in their trade', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: 'PENDING',
        assignedWorkerId: null,
      });
      mockStorageService.upload.mockResolvedValue({
        url: 'http://example.com/budget.jpg',
        key: 'requests/budget.jpg',
      });
      mockPrismaService.attachment.create.mockResolvedValue({
        id: 'att3',
        url: 'http://example.com/budget.jpg',
        type: 'BUDGET_DOC',
        originalName: 'budget.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/budget.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
      });

      const result = await service.create(
        { type: 'BUDGET_DOC', requestId: 'req1' },
        mockFile,
        workerUser,
      );

      expect(result.type).toEqual('BUDGET_DOC');
    });

    it('should block a WORKER from attaching BUDGET_DOC outside quoting', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: 'APPROVED',
        assignedWorkerId: 'other-worker',
      });

      await expect(
        service.create(
          { type: 'BUDGET_DOC', requestId: 'req1' },
          mockFile,
          workerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should block a WORKER from attaching ISSUE_EVIDENCE', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: 'PENDING',
        assignedWorkerId: null,
      });

      await expect(
        service.create(
          { type: 'ISSUE_EVIDENCE', requestId: 'req1' },
          mockFile,
          workerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow only the assigned WORKER to attach WORK_PROOF', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: 'IN_PROGRESS',
        assignedWorkerId: 'worker1',
      });
      mockStorageService.upload.mockResolvedValue({
        url: 'http://example.com/proof.jpg',
        key: 'requests/proof.jpg',
      });
      mockPrismaService.attachment.create.mockResolvedValue({
        id: 'att4',
        url: 'http://example.com/proof.jpg',
        type: 'WORK_PROOF',
        originalName: 'proof.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/proof.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
      });

      const result = await service.create(
        { type: 'WORK_PROOF', requestId: 'req1' },
        mockFile,
        workerUser,
      );

      expect(result.type).toEqual('WORK_PROOF');
    });

    it('should block WORK_PROOF from a worker that is not assigned', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: 'IN_PROGRESS',
        assignedWorkerId: 'worker2',
      });

      await expect(
        service.create(
          { type: 'WORK_PROOF', requestId: 'req1' },
          mockFile,
          workerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findByRequest', () => {
    it('should return attachments for a request the user can access', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);
      mockPrismaService.attachment.findMany.mockResolvedValue([
        {
          id: 'att1',
          url: 'http://example.com/test.jpg',
          type: 'ISSUE_EVIDENCE',
          originalName: 'photo.jpg',
          mimeType: 'image/jpeg',
          size: 1024,
          storageKey: 'requests/test.jpg',
          uploadedAt: new Date(),
          requestId: 'req1',
        },
      ]);

      const result = await service.findByRequest('req1', syndicUser);
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual('att1');
    });

    it('should throw NotFoundException if request does not exist', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(null);

      await expect(service.findByRequest('unknown', adminUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException for a request outside the user condominium', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        condominiumId: 'condo2',
      });

      await expect(service.findByRequest('req1', syndicUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should block WORKER from viewing attachments of an OPEN request', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue(mockRequest);

      await expect(service.findByRequest('req1', workerUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow WORKER to view attachments of a non-OPEN request', async () => {
      mockPrismaService.request.findUnique.mockResolvedValue({
        ...mockRequest,
        status: 'PENDING',
      });
      mockPrismaService.attachment.findMany.mockResolvedValue([]);

      const result = await service.findByRequest('req1', workerUser);
      expect(result).toEqual([]);
    });
  });

  describe('remove', () => {
    it('should delete an attachment', async () => {
      mockPrismaService.attachment.findUnique.mockResolvedValue({
        id: 'att1',
        url: 'http://example.com/test.jpg',
        type: 'ISSUE_EVIDENCE',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/test.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
        request: mockRequest,
      });
      mockStorageService.delete.mockResolvedValue(undefined);
      mockPrismaService.attachment.delete.mockResolvedValue(undefined);

      await service.remove('att1', adminUser);

      expect(mockStorageService.delete).toHaveBeenCalledWith(
        'requests/test.jpg',
      );
      expect(mockPrismaService.attachment.delete).toHaveBeenCalledWith({
        where: { id: 'att1' },
      });
    });

    it('should throw NotFoundException if attachment does not exist', async () => {
      mockPrismaService.attachment.findUnique.mockResolvedValue(null);

      await expect(service.remove('nonexistent', adminUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException for a RESIDENT with pending membership', async () => {
      mockPrismaService.attachment.findUnique.mockResolvedValue({
        id: 'att1',
        url: 'http://example.com/test.jpg',
        type: 'ISSUE_EVIDENCE',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/test.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
        request: mockRequest,
      });

      const pendingResident = {
        id: 'user1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.PENDING,
      };

      await expect(service.remove('att1', pendingResident)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow the owner RESIDENT to delete an attachment from own open request', async () => {
      mockPrismaService.attachment.findUnique.mockResolvedValue({
        id: 'att1',
        url: 'http://example.com/test.jpg',
        type: 'ISSUE_EVIDENCE',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/test.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
        request: mockRequest,
      });
      mockStorageService.delete.mockResolvedValue(undefined);
      mockPrismaService.attachment.delete.mockResolvedValue(undefined);

      const residentOwner = {
        id: 'user1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await service.remove('att1', residentOwner);

      expect(mockStorageService.delete).toHaveBeenCalledWith(
        'requests/test.jpg',
      );
    });

    it('should throw ForbiddenException if RESIDENT tries to delete another user attachment', async () => {
      mockPrismaService.attachment.findUnique.mockResolvedValue({
        id: 'att1',
        url: 'http://example.com/test.jpg',
        type: 'ISSUE_EVIDENCE',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/test.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
        request: mockRequest,
      });

      const otherResident = {
        id: 'userX',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await expect(service.remove('att1', otherResident)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException if RESIDENT tries to delete attachment from a non-open request', async () => {
      mockPrismaService.attachment.findUnique.mockResolvedValue({
        id: 'att1',
        url: 'http://example.com/test.jpg',
        type: 'ISSUE_EVIDENCE',
        originalName: 'photo.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        storageKey: 'requests/test.jpg',
        uploadedAt: new Date(),
        requestId: 'req1',
        request: {
          ...mockRequest,
          requesterId: 'user1',
          status: 'IN_PROGRESS',
        },
      });

      const residentOwner = {
        id: 'user1',
        role: CondominiumRole.RESIDENT,
        condominiumId: 'condo1',
        membershipStatus: MembershipStatus.APPROVED,
      };

      await expect(service.remove('att1', residentOwner)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  it('should throw NotFoundException when getting a missing attachment', async () => {
    mockPrismaService.attachment.findUnique.mockResolvedValue(null);

    await expect(service.getContentUrl('missing', adminUser)).rejects.toThrow(
      NotFoundException,
    );
  });
});
