import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { getProfileApi, updateProfileApi, changePasswordApi } from '../../services/api';
import { validateStrongPassword, extractErrorInfo, isMasterLoginSession } from '../../utils/validation';
import { ShimmerProfile } from '../../components/Shimmer';

const ProfileSetting = ({ userName, setUserName, isMasterLogin: propIsMasterLogin }) => {
  const isMasterLogin = propIsMasterLogin ?? isMasterLoginSession();

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    oldPassword: '',
    password: '',
    confirmPassword: '',
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [avatar, setAvatar] = useState(null);
  const [passwordError, setPasswordError] = useState('');

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await getProfileApi();
      const data = res?.data || res;
      if (data) {
        setForm(prev => ({
          ...prev,
          firstName: data.firstName || data.first_name || '',
          lastName: data.lastName || data.last_name || '',
          email: data.email || '',
          phone: data.phone || '',
        }));
        if (data.profilePicture) {
          setAvatar(data.profilePicture);
        }
        if (data.firstName || data.lastName) {
          setUserName(`${data.firstName || ''} ${data.lastName || ''}`.trim());
        }
      }
    } catch (err) {
      console.error('Failed to fetch profile:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleChange = e => {
    const { name, value } = e.target;
    setForm(p => ({ ...p, [name]: value }));
    if (name === 'password' || name === 'confirmPassword') {
      setPasswordError('');
    }
  };

  const handleSave = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      return toast.error('First and Last name are required.');
    }

    // Validate password change if entered
    if (form.password) {
      if (isMasterLogin) {
        return toast.error('Password changes are blocked during Admin / Master Login sessions.');
      }
      const pwdCheck = validateStrongPassword(form.password);
      if (!pwdCheck.valid) {
        setPasswordError(pwdCheck.message);
        return toast.error(pwdCheck.message);
      }
      if (form.password !== form.confirmPassword) {
        setPasswordError('Passwords do not match.');
        return toast.error('Passwords do not match.');
      }
    }

    setSaving(true);
    try {
      // 1. Update Profile Info (PUT /api/v1/parents/profile)
      await updateProfileApi({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim(),
      });

      setUserName(`${form.firstName.trim()} ${form.lastName.trim()}`);
      toast.success('Profile updated successfully!');

      // 2. Change password if filled (POST /api/v1/parents/change-password)
      if (form.password && !isMasterLogin) {
        const pwdPayload = {
          newPassword: form.password,
          confirmPassword: form.confirmPassword,
        };
        if (form.oldPassword) {
          pwdPayload.oldPassword = form.oldPassword;
        }
        await changePasswordApi(pwdPayload);
        toast.success('Password updated!');
        setForm(p => ({ ...p, oldPassword: '', password: '', confirmPassword: '' }));
        setPasswordError('');
      }
    } catch (err) {
      const info = extractErrorInfo(err);
      if (info.errorCode === 'err_master_restricted') {
        toast.error('Password changes are restricted while logged in as Admin.');
      } else {
        toast.error(info.message || 'Failed to update profile');
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setAvatar(reader.result);
    reader.readAsDataURL(file);
  };

  const initials = `${form.firstName[0] || 'T'}${form.lastName[0] || 'P'}`.toUpperCase();

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Profile Settings</h1>
        <p className="page-subtitle">Manage your parent account configurations and contact information.</p>
      </div>

      <div className="card" style={{ maxWidth: 760 }}>
        <div className="card-body">
          {loading ? (
            <ShimmerProfile />
          ) : (
            <>
              {/* Avatar */}
              <div className="profile-avatar-area">
                {avatar ? (
                  <img src={avatar} alt="Avatar" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} />
                ) : (
                  <div className="profile-avatar">{initials}</div>
                )}
                <div style={{ display: 'flex', gap: 10 }}>
                  <label className="btn-primary" style={{ cursor: 'pointer', padding: '10px 20px', fontSize: 12, fontWeight: 700, letterSpacing: 0.5, borderRadius: 8, background: '#006D77', color: 'white', display: 'inline-block' }}>
                    CHANGE PICTURE
                    <input type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />
                  </label>
                  <button
                    className="btn-outline-danger"
                    style={{ fontSize: 12, fontWeight: 600 }}
                    onClick={() => { setAvatar(null); toast.info('Picture deleted.'); }}
                  >
                    DELETE PICTURE
                  </button>
                </div>
              </div>

              {/* Form */}
              <div className="form-grid" style={{ marginBottom: 20 }}>
                <div className="form-group">
                  <label>First Name</label>
                  <input name="firstName" value={form.firstName} onChange={handleChange} placeholder="First name" />
                </div>
                <div className="form-group">
                  <label>Last Name</label>
                  <input name="lastName" value={form.lastName} onChange={handleChange} placeholder="Last name" />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input name="email" value={form.email} disabled placeholder="email@example.com" style={{ background: '#F3F4F6', cursor: 'not-allowed' }} />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input name="phone" value={form.phone} onChange={handleChange} placeholder="(000) 000-0000" />
                </div>
              </div>

              <hr style={{ border: 'none', borderTop: '1px solid #E5E7EB', marginBottom: 18 }} />

              <div style={{ marginBottom: 12 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: '#1E293B', margin: '0 0 4px' }}>
                  Change Password
                </h3>
                {isMasterLogin ? (
                  <div style={{
                    background: '#FEF3C7',
                    border: '1px solid #FCD34D',
                    color: '#92400E',
                    padding: '10px 14px',
                    borderRadius: 8,
                    fontSize: 12.5,
                    marginTop: 8,
                  }}>
                    Password changes are disabled while logged in as Admin (Master Login session).
                  </div>
                ) : (
                  <p style={{ fontSize: 12, color: '#64748B', margin: '0 0 12px' }}>
                    New passwords must be at least 8 characters and include 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character.
                  </p>
                )}
              </div>

              {!isMasterLogin && (
                <>
                  <div className="form-grid" style={{ marginBottom: 12 }}>
                    <div className="form-group" style={{ position: 'relative', gridColumn: '1 / -1' }}>
                      <label>Current Password (required if changing password)</label>
                      <input
                        name="oldPassword"
                        type={showOldPassword ? 'text' : 'password'}
                        value={form.oldPassword}
                        onChange={handleChange}
                        placeholder="Enter current password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOldPassword(p => !p)}
                        style={{ position: 'absolute', right: 12, top: 33, background: 'none', border: 'none', cursor: 'pointer', color: '#9CA3AF' }}
                      >
                        <i className={`lni ${showOldPassword ? 'lni-eye-off' : 'lni-eye'}`} />
                      </button>
                    </div>
                    <div className="form-group" style={{ position: 'relative' }}>
                      <label>New Password (optional)</label>
                      <input
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={handleChange}
                        placeholder="Min 8 chars, A-z, 0-9, !@#"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(p => !p)}
                        style={{ position: 'absolute', right: 12, top: 33, background: 'none', border: 'none', cursor: 'pointer', color: '#9CA3AF' }}
                      >
                        <i className={`lni ${showPassword ? 'lni-eye-off' : 'lni-eye'}`} />
                      </button>
                    </div>
                    <div className="form-group" style={{ position: 'relative' }}>
                      <label>Confirm New Password</label>
                      <input
                        name="confirmPassword"
                        type={showConfirm ? 'text' : 'password'}
                        value={form.confirmPassword}
                        onChange={handleChange}
                        placeholder="Confirm new password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm(p => !p)}
                        style={{ position: 'absolute', right: 12, top: 33, background: 'none', border: 'none', cursor: 'pointer', color: '#9CA3AF' }}
                      >
                        <i className={`lni ${showConfirm ? 'lni-eye-off' : 'lni-eye'}`} />
                      </button>
                    </div>
                  </div>
                  {passwordError && (
                    <div style={{ color: '#DC2626', fontSize: 12.5, marginBottom: 14, fontWeight: 500 }}>
                      {passwordError}
                    </div>
                  )}
                </>
              )}

              <hr style={{ border: 'none', borderTop: '1px solid #E5E7EB', marginBottom: 20 }} />

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn-primary" onClick={handleSave} disabled={saving}>
                  {saving ? 'SAVING...' : 'SAVE CHANGES'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default ProfileSetting;
