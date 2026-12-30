import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { getGradesApi, getClassroomsApi, updateChildApi } from '../services/api';
import { extractErrorInfo } from '../utils/validation';
import CustomSelect from './CustomSelect';

export default function VerifyGradeModal({ isOpen, onClose, child, onVerified }) {
  const [grades, setGrades] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [selectedGrade, setSelectedGrade] = useState('');
  const [selectedClassroom, setSelectedClassroom] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const campusId = child?.campusId || child?.campusInfo?.id || 465;
  const studentName =
    child?.fullName ||
    child?.name ||
    `${child?.firstName || ''} ${child?.lastName || ''}`.trim() ||
    'Student';

  const loadClassroomsForGrade = async (gradeId, preferredRoomId = null) => {
    if (!gradeId) {
      setClassrooms([]);
      setSelectedClassroom('');
      return;
    }
    try {
      const cRes = await getClassroomsApi(gradeId, campusId);
      let clist = Array.isArray(cRes?.data) ? cRes.data : Array.isArray(cRes) ? cRes : [];
      if (clist.length === 0) {
        const allRes = await getClassroomsApi('', campusId);
        clist = Array.isArray(allRes?.data) ? allRes.data : Array.isArray(allRes) ? allRes : [];
      }
      setClassrooms(clist);
      if (preferredRoomId && clist.some(c => String(c.id) === String(preferredRoomId))) {
        setSelectedClassroom(String(preferredRoomId));
      } else if (clist.length > 0) {
        setSelectedClassroom(String(clist[0].id));
      } else {
        setSelectedClassroom('');
      }
    } catch {
      setClassrooms([]);
    }
  };

  useEffect(() => {
    if (!isOpen || !child) return;
    setLoading(true);
    const initialGrade = child.gradeId || child.gradeInfo?.id || (typeof child.grade === 'number' ? child.grade : '');
    const initialRoom = child.classroomId || child.classInfo?.id || (typeof child.classroom === 'number' ? child.classroom : '');

    getGradesApi(campusId)
      .then(async (gRes) => {
        const glist = Array.isArray(gRes?.data) ? gRes.data : Array.isArray(gRes) ? gRes : [];
        setGrades(glist);
        const targetGrade =
          initialGrade && glist.some(g => String(g.id) === String(initialGrade))
            ? String(initialGrade)
            : glist[0]
              ? String(glist[0].id)
              : '';
        setSelectedGrade(targetGrade);
        if (targetGrade) {
          await loadClassroomsForGrade(targetGrade, initialRoom);
        }
      })
      .catch(() => {
        setGrades([]);
      })
      .finally(() => setLoading(false));
  }, [isOpen, child, campusId]);

  if (!isOpen || !child) return null;

  const handleGradeSelect = async (newGradeId) => {
    setSelectedGrade(newGradeId);
    setSelectedClassroom('');
    await loadClassroomsForGrade(newGradeId);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedGrade) {
      toast.warn('Please select a grade.');
      return;
    }
    if (!selectedClassroom && classrooms.length > 0) {
      toast.warn('Please select a classroom.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        firstName: child.firstName || studentName.split(' ')[0] || 'Student',
        lastName: child.lastName || studentName.split(' ').slice(1).join(' ') || '',
        campusId: parseInt(campusId, 10) || 465,
        grade: parseInt(selectedGrade, 10),
        classroom: parseInt(selectedClassroom || 1, 10),
      };
      await updateChildApi(child.id, payload);
      toast.success(`Grade and classroom verified for ${studentName}!`);
      if (onVerified) onVerified(child.id, payload);
      onClose();
    } catch (err) {
      const info = extractErrorInfo(err);
      toast.error(info.message || 'Could not verify grade. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => !saving && onClose()} style={{ zIndex: 1250 }}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: '50%',
              background: '#FEF3C7',
              color: '#D97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20,
              flexShrink: 0,
            }}
          >
            <i className="lni lni-graduation" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#1E293B' }}>
              Verify Student Grade &amp; Classroom
            </h3>
            <span style={{ fontSize: 12.5, color: '#64748B' }}>
              Required before placing new meal orders for <strong>{studentName}</strong>
            </span>
          </div>
        </div>

        <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, marginBottom: 16 }}>
          A new school year has started. Please confirm or update {studentName}&apos;s current grade and classroom below to unlock meal ordering.
        </p>

        {loading ? (
          <div style={{ padding: 20, textAlign: 'center', color: '#64748B', fontSize: 13 }}>
            Loading grades and classrooms...
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                Current Grade
              </label>
              <CustomSelect
                className="checkout-card-input"
                value={selectedGrade}
                onChange={e => handleGradeSelect(e.target.value)}
              >
                <option value="">Select Grade</option>
                {grades.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </CustomSelect>
            </div>

            <div className="form-group" style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                Current Classroom / Division
              </label>
              <CustomSelect
                className="checkout-card-input"
                value={selectedClassroom}
                onChange={e => setSelectedClassroom(e.target.value)}
                disabled={!selectedGrade}
              >
                <option value="">Select Classroom</option>
                {classrooms.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </CustomSelect>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-cancel" disabled={saving} onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Verifying...' : 'Confirm & Save Grade'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
