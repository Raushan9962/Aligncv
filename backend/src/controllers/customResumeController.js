import path from 'node:path';
import {
  deleteCustomResume,
  findCustomResumeByIdForUser,
  insertCustomResume,
  listCustomResumesByUserId,
  setDefaultCustomResume,
} from '../models/customResumeModel.js';
import { recordAuditEvent } from '../models/sourceJobModel.js';
import { readResumeFile } from '../services/fileService.js';

export function listCustomResumes(req, res) {
  res.json({ resumes: listCustomResumesByUserId(req.user.id) });
}

export async function uploadCustomResume(req, res, next) {
  try {
    if (!req.file) {
      res.status(422).json({ detail: 'Please choose a PDF or DOCX resume file to upload.' });
      return;
    }
    if (!req.file.buffer || req.file.buffer.length === 0) {
      res.status(422).json({ detail: 'Uploaded file is empty.' });
      return;
    }

    const originalName = String(req.file.originalname || 'custom_resume.pdf').trim();
    const ext = path.extname(originalName).toLowerCase();
    if (ext !== '.pdf' && ext !== '.docx') {
      res.status(415).json({ detail: 'Only PDF and DOCX files are supported for pre-built custom resumes.' });
      return;
    }

    if (ext === '.pdf' && !req.file.buffer.subarray(0, 5).toString('ascii').startsWith('%PDF-')) {
      res.status(422).json({ detail: 'Invalid or corrupted PDF file.' });
      return;
    }

    // Extract text for validation (DOCX must parse cleanly; scanned/Canva PDFs are allowed as valid visual PDFs)
    let extractedText = '';
    try {
      extractedText = await readResumeFile(originalName, req.file.buffer);
    } catch (err) {
      if (ext === '.docx') throw err;
    }

    const format = ext === '.docx' ? 'docx' : 'pdf';
    const mimeType =
      format === 'docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf';
    const label = String(req.body?.label || originalName.replace(/\.(pdf|docx)$/i, '')).trim().slice(0, 120);
    const makeDefault = req.body?.makeDefault === undefined ? true : String(req.body.makeDefault) !== 'false';

    const saved = insertCustomResume(req.user.id, {
      label,
      fileName: originalName,
      mimeType,
      fileSize: req.file.buffer.length,
      format,
      contentBuffer: req.file.buffer,
      extractedText,
      makeDefault,
    });

    recordAuditEvent(req.user.id, {
      eventType: 'custom_resume_uploaded',
      entityType: 'custom_resume',
      entityId: saved.id,
      summary: `Uploaded pre-built ${format.toUpperCase()} resume "${saved.label}" (${saved.fileName})`,
    });

    res.json({
      resume: {
        id: saved.id,
        label: saved.label,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        format: saved.format,
        isDefault: saved.isDefault,
        hasExtractedText: saved.hasExtractedText,
        createdAt: saved.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
}

export function markDefaultCustomResume(req, res) {
  const updated = setDefaultCustomResume(req.params.id, req.user.id);
  if (!updated) {
    res.status(404).json({ detail: 'Custom resume not found' });
    return;
  }
  res.json({
    resume: {
      id: updated.id,
      label: updated.label,
      fileName: updated.fileName,
      mimeType: updated.mimeType,
      fileSize: updated.fileSize,
      format: updated.format,
      isDefault: updated.isDefault,
      hasExtractedText: updated.hasExtractedText,
      createdAt: updated.createdAt,
    },
  });
}

export function downloadCustomResume(req, res) {
  const item = findCustomResumeByIdForUser(req.params.id, req.user.id);
  if (!item) {
    res.status(404).json({ detail: 'Custom resume not found' });
    return;
  }
  const safeName = item.fileName.replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', item.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.send(item.contentBuffer);
}

export function removeCustomResume(req, res) {
  const ok = deleteCustomResume(req.params.id, req.user.id);
  if (!ok) {
    res.status(404).json({ detail: 'Custom resume not found' });
    return;
  }
  res.json({ deleted: true });
}
