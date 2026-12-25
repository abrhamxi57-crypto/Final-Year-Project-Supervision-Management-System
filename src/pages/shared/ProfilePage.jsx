import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, extractApiError } from '../../services/apiClient';
import { AlertBanner, Modal, PageHeader, ProgressBar, UserAvatar } from '../../components/ui';
import { validateAvatarFileMeta } from '../../utils/domainRules';

const ROLE_AVATAR_TONE = {
  STUDENT: 'blue',
  ADVISOR: 'emerald',
  DEPARTMENT_HEAD: 'indigo',
  EXAMINER: 'amber',
};

export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const fileInputRef = useRef(null);

  const [phone, setPhone] = useState(user?.phone ?? '');
  const [officeLocation, setOfficeLocation] = useState(user?.officeLocation ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  // Profile photo management state
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [removeModalOpen, setRemoveModalOpen] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);

  useEffect(() => {
    setPhone(user?.phone ?? '');
    setOfficeLocation(user?.officeLocation ?? '');
  }, [user?.phone, user?.officeLocation]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!user) return null;

  const avatarTone = ROLE_AVATAR_TONE[user.role] ?? 'indigo';
  const roleDetails = user.roleDetails ?? {};
  const displayedAvatarSrc = previewUrl || user.avatarUrl || null;

  const clearPendingSelection = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e) => {
    setMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const check = validateAvatarFileMeta(file.name, file.type, file.size);
    if (!check.valid) {
      setMessage({ kind: 'error', text: check.reason });
      e.target.value = '';
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setUploadProgress(0);
  };

  const handleUploadPhoto = async () => {
    if (!selectedFile) return;
    setUploadingPhoto(true);
    setUploadProgress(0);
    setMessage(null);

    try {
      const formData = new FormData();
      formData.append('avatar', selectedFile);

      await apiClient.post('/auth/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const pct = Math.min(100, Math.round((progressEvent.loaded / progressEvent.total) * 100));
            setUploadProgress(pct);
          }
        },
      });

      await refreshProfile();
      clearPendingSelection();
      setMessage({ kind: 'success', text: 'Profile photo updated successfully.' });
    } catch (err) {
      setMessage({ kind: 'error', text: extractApiError(err, 'Unable to upload profile photo.') });
      setUploadProgress(0);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleConfirmRemovePhoto = async () => {
    setRemovingPhoto(true);
    setMessage(null);
    try {
      await apiClient.delete('/auth/avatar');
      await refreshProfile();
      clearPendingSelection();
      setRemoveModalOpen(false);
      setMessage({
        kind: 'success',
        text: 'Profile photo removed. Reverted to your default initials avatar.',
      });
    } catch (err) {
      setMessage({ kind: 'error', text: extractApiError(err, 'Unable to remove profile photo.') });
    } finally {
      setRemovingPhoto(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await apiClient.put('/auth/profile', {
        phone: phone.trim() || null,
        officeLocation: officeLocation.trim() || null,
      });
      await refreshProfile();
      setMessage({ kind: 'success', text: 'Profile contact details updated.' });
    } catch (err) {
      setMessage({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        eyebrow="Institutional Identity"
        title="Account Profile & Settings"
        subtitle="Manage your profile photo, institutional identity, and contact details."
      />

      {message && (
        <AlertBanner
          kind={message.kind}
          message={message.text}
          onDismiss={() => setMessage(null)}
        />
      )}

      {/* Profile Photo Management Card */}
      <div className="card-surface p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="relative shrink-0 self-center sm:self-start">
            <UserAvatar
              name={user.fullName}
              src={displayedAvatarSrc}
              size="xl"
              tone={avatarTone}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPhoto || removingPhoto}
              aria-label="Select profile photo"
              title="Select profile photo"
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#229ae6] hover:bg-[#197ec4] text-white ring-2 ring-white dark:ring-[#0e1f34] flex items-center justify-center shadow-md transition-colors disabled:opacity-50"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
            <div>
              <h2 className="text-lg font-bold text-[#0b639c] dark:text-white truncate">
                {user.fullName}
              </h2>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="px-2 py-0.5 rounded-full bg-[#e8f4fc] dark:bg-sky-950/60 text-[#0b639c] dark:text-sky-300 font-medium ring-1 ring-inset ring-[#229ae6]/25 dark:ring-sky-500/30">
                  {user.role.replace(/_/g, ' ')}
                </span>
                <span className="font-mono-tabular">{user.email}</span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                JPG, JPEG, PNG, or WebP · Max file size 5 MB
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Profile photo file input"
            />

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto || removingPhoto}
                className="btn-secondary text-xs py-2 px-3.5"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{user.avatarUrl || previewUrl ? 'Change Photo' : 'Upload Photo'}</span>
              </button>

              {selectedFile && (
                <>
                  <button
                    type="button"
                    onClick={handleUploadPhoto}
                    disabled={uploadingPhoto}
                    className="btn-primary text-xs py-2 px-3.5"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{uploadingPhoto ? `Uploading ${uploadProgress}%...` : 'Save Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearPendingSelection}
                    disabled={uploadingPhoto}
                    className="btn-secondary text-xs py-2 px-3"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </>
              )}

              {user.avatarUrl && !selectedFile && (
                <button
                  type="button"
                  onClick={() => setRemoveModalOpen(true)}
                  disabled={uploadingPhoto || removingPhoto}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove Photo</span>
                </button>
              )}
            </div>

            {selectedFile && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-medium text-[#0b639c] dark:text-[#38bdf8]">
                  Preview ready: {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB) — click Save Photo to apply.
                </div>
                {uploadingPhoto && (
                  <ProgressBar value={uploadProgress} size="sm" tone="blue" />
                )}
              </div>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-4 border-t border-slate-200/80 dark:border-slate-800">
          {user.institutionalId && (
            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Institutional ID</dt>
              <dd className="mt-1 font-mono-tabular font-bold text-[#0b639c] dark:text-[#38bdf8]">
                {user.institutionalId}
              </dd>
            </div>
          )}
          <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Department</dt>
            <dd className="mt-1 font-semibold text-[#0a2540] dark:text-white">
              {user.departmentName ?? 'School of Computing'}
            </dd>
          </div>
          {typeof roleDetails.studentNumber === 'string' && (
            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Student Number</dt>
              <dd className="mt-1 font-mono-tabular font-semibold text-[#0a2540] dark:text-white">
                {roleDetails.studentNumber}
              </dd>
            </div>
          )}
          {typeof roleDetails.program === 'string' && (
            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Degree Program</dt>
              <dd className="mt-1 font-semibold text-[#0a2540] dark:text-white">
                {roleDetails.program}
              </dd>
            </div>
          )}
          {typeof roleDetails.staffNumber === 'string' && (
            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
              <dt className="text-xs text-slate-500 dark:text-slate-400">
                Staff / Examiner Number
              </dt>
              <dd className="mt-1 font-mono-tabular font-semibold text-[#0a2540] dark:text-white">
                {roleDetails.staffNumber}
              </dd>
            </div>
          )}
          {typeof roleDetails.specialization === 'string' && (
            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5 sm:col-span-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Specialization</dt>
              <dd className="mt-1 font-semibold text-[#0a2540] dark:text-white">
                {roleDetails.specialization}
              </dd>
            </div>
          )}
        </dl>
      </div>

      {/* Contact & Office Details */}
      <form onSubmit={handleSave} className="card-surface p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
          Contact &amp; Office Details
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-phone"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Phone Number
            </label>
            <input
              id="profile-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+251 91 234 5678"
              className="input-field mt-1.5"
            />
          </div>
          <div>
            <label
              htmlFor="profile-office"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Office / Campus Location
            </label>
            <input
              id="profile-office"
              type="text"
              value={officeLocation}
              onChange={(e) => setOfficeLocation(e.target.value)}
              placeholder="Computing Building, Room 312"
              className="input-field mt-1.5"
            />
          </div>
        </div>
        <div className="pt-2">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Remove Photo Confirmation Modal */}
      <Modal
        open={removeModalOpen}
        onClose={() => !removingPhoto && setRemoveModalOpen(false)}
        title="Remove Profile Photo?"
        subtitle="Your account will revert to displaying your default initials avatar across dashboards and cards."
      >
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={removingPhoto}
            onClick={() => setRemoveModalOpen(false)}
            className="btn-secondary text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={removingPhoto}
            onClick={handleConfirmRemovePhoto}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{removingPhoto ? 'Removing...' : 'Remove Photo'}</span>
          </button>
        </div>
      </Modal>
    </div>
  );
}
