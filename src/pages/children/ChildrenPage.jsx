import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { FiEdit2, FiTrash2, FiRefreshCw } from 'react-icons/fi';
import { LuScan } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';
import {
  getChildrenApi,
  addChildApi,
  updateChildApi,
  deleteChildApi,
} from '../../services/api';
import { extractErrorInfo } from '../../utils/validation';
import { ShimmerTable } from '../../components/Shimmer';
import CreateChildModal from '../../components/CreateChildModal';
import VerifyGradeModal from '../../components/VerifyGradeModal';

const ChildrenPage = ({ tenantConfig }) => {
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [search, setSearch] = useState('');
  const [idFilter, setIdFilter] = useState('');
  const [campusFilter, setCampusFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editStudent, setEditStudent] = useState(null);
  const [verifyGradeStudent, setVerifyGradeStudent] = useState(null);

  const fetchChildren = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await getChildrenApi();
      if (response && Array.isArray(response.data)) {
        const mapped = response.data.map((c, index) => {
          const firstName = c.firstName || '';
          const lastName = c.lastName || '';
          const fullName = c.name || c.fullName || `${firstName} ${lastName}`.trim() || 'Unnamed Student';

          const campusName = c.campusInfo?.name || c.campusName || (typeof c.campus === 'string' ? c.campus : '--');
          const gradeName = c.gradeInfo?.name || c.gradeName || (typeof c.grade === 'string' ? c.grade : (c.grade ? String(c.grade) : '--'));
          const className = c.classroomName || c.classInfo?.name || c.className || (typeof c.classroom === 'string' ? c.classroom : (c.classroom ? String(c.classroom) : '--'));

          const programName =
            c.categoryInfo?.name ||
            (typeof c.category === 'string' && c.category ? c.category : null) ||
            '--';

          const drinkName =
            c.drinkInfo?.name ||
            (typeof c.drink === 'string' && c.drink ? c.drink : null) ||
            '--';

          return {
            ...c,
            id: c.id || index + 1,
            firstName,
            lastName,
            name: String(fullName),
            studentId: String(c.sid || c.studentId || '--'),
            campus: String(campusName),
            campusId: c.campusId || c.campusInfo?.id || null,
            grade: String(gradeName),
            gradeId: c.gradeId || c.gradeInfo?.id || (typeof c.grade === 'number' ? c.grade : null),
            classroom: String(className),
            classroomId: c.classroomId || c.classInfo?.id || (typeof c.classroom === 'number' ? c.classroom : null),
            program: String(programName),
            drinkName: String(drinkName),
            needsGradeUpdate: Boolean(c.needsGradeUpdate),
          };
        });
        setStudents(mapped);
      } else {
        setStudents([]);
      }
    } catch (err) {
      console.error('Failed to fetch children:', err);
      const info = extractErrorInfo(err);
      setErrorMsg(info.message || 'Unable to load children from server.');
      setStudents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChildren();
  }, []);

  const filtered = students.filter(s =>
    String(s.name || '').toLowerCase().includes(search.toLowerCase()) &&
    String(s.studentId || '').toLowerCase().includes(idFilter.toLowerCase()) &&
    String(s.campus || '').toLowerCase().includes(campusFilter.toLowerCase()) &&
    String(s.grade || '').toLowerCase().includes(gradeFilter.toLowerCase())
  );

  const handleAdd = () => { setEditStudent(null); setModalOpen(true); };
  const handleEdit = (s) => { setEditStudent(s); setModalOpen(true); };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to remove this child?')) return;
    try {
      await deleteChildApi(id);
      setStudents(prev => prev.filter(s => s.id !== id));
      toast.success('Student removed.');
    } catch (err) {
      const info = extractErrorInfo(err);
      toast.error(info.message || 'Failed to remove student.');
    }
  };

  const handleSave = async (form) => {
    const apiPayload = {
      firstName: form.firstName || 'Student',
      lastName: form.lastName || 'User',
      campusId: parseInt(form.campusId || 465, 10) || 465,
      campusCode: form.campusCode || '',
      grade: parseInt(form.gradeId || form.grade || 1, 10) || 1,
      classroom: parseInt(form.classroomId || form.classroom || 1, 10) || 1,
      allergens: form.allergens || [],
      preferredSize: form.preferredSize !== undefined ? form.preferredSize : 0,
    };

    if (form.drink !== undefined) {
      apiPayload.drink = form.drink;
    }

    if (editStudent) {
      try {
        await updateChildApi(editStudent.id, apiPayload);
        toast.success('Student profile updated!');
        fetchChildren();
      } catch (err) {
        const info = extractErrorInfo(err);
        toast.error(info.message || 'Failed to update student.');
        throw err;
      }
    } else {
      try {
        const res = await addChildApi(apiPayload);
        if (res && (res.status === 'success' || res.data || res.id)) {
          toast.success('Student added successfully!');
          fetchChildren();
        } else {
          toast.error(res?.message || 'Could not add student.');
        }
      } catch (err) {
        const info = extractErrorInfo(err);
        toast.error(info.message || 'Failed to add student.');
        throw err;
      }
    }
  };

  return (
    <>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Children Database</h1>
          <p className="page-subtitle">Manage your children profiles, drinks, programs, and classrooms</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-cancel" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={fetchChildren} disabled={loading}>
            <FiRefreshCw className={loading ? 'spin-icon' : ''} /> {loading ? 'Loading...' : 'Refresh'}
          </button>
          <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={handleAdd}>
            + ADD CHILD
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="login-error-alert" style={{ marginBottom: 16 }}>
          <span>Notice: {errorMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="filter-bar">
        <input
          placeholder="🔍 Search Name"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <input
          placeholder="Student ID"
          value={idFilter}
          onChange={e => setIdFilter(e.target.value)}
        />
        <input
          placeholder="Campus"
          value={campusFilter}
          onChange={e => setCampusFilter(e.target.value)}
        />
        <input
          placeholder="Grade"
          value={gradeFilter}
          onChange={e => setGradeFilter(e.target.value)}
        />
      </div>

      {/* Table */}
      {loading ? (
        <ShimmerTable rows={5} cols={8} />
      ) : (
        <div className="hl-table-wrap">
          <table className="hl-table">
            <thead>
              <tr>
                <th>NAME</th>
                <th>STUDENT ID</th>
                <th>CAMPUS</th>
                <th>GRADE</th>
                <th>CLASSROOM/DIVISION</th>
                <th>PROGRAM</th>
                <th>FAVORITE DRINK</th>
                <th style={{ textAlign: 'right' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: '#9CA3AF', padding: 40 }}>
                    No students found.
                  </td>
                </tr>
              ) : filtered.map(s => (
                <tr key={s.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ color: '#006D77', fontWeight: 600 }}>{s.name}</span>
                      {s.needsGradeUpdate && (
                        <button
                          type="button"
                          onClick={() => setVerifyGradeStudent(s)}
                          style={{
                            background: '#FEF3C7',
                            border: '1px solid #F59E0B',
                            color: '#92400E',
                            borderRadius: 10,
                            padding: '2px 8px',
                            fontSize: 10.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Verify Grade
                        </button>
                      )}
                    </div>
                  </td>
                  <td>{s.studentId}</td>
                  <td>{s.campus}</td>
                  <td>{s.grade}</td>
                  <td>{s.classroom}</td>
                  <td>
                    {s.program}
                    {s.categoryInfo?.discount > 0 && (
                      <span style={{ fontSize: 11, color: '#059669', marginLeft: 4 }}>
                        ({s.categoryInfo.discount}% off)
                      </span>
                    )}
                  </td>
                  <td>{s.drinkName}</td>
                  <td>
                    <div className="action-btns" style={{ justifyContent: 'flex-end' }}>
                      <button className="action-btn teal" title="Lunch Card" onClick={() => navigate('/lunchcard')}>
                        <LuScan size={14} />
                      </button>
                      <button className="action-btn orange" title="Edit" onClick={() => handleEdit(s)}>
                        <FiEdit2 size={13} />
                      </button>
                      <button className="action-btn red" title="Delete" onClick={() => handleDelete(s.id)}>
                        <FiTrash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateChildModal
        isOpen={modalOpen}
        student={editStudent}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        tenantConfig={tenantConfig}
      />

      <VerifyGradeModal
        isOpen={Boolean(verifyGradeStudent)}
        child={verifyGradeStudent}
        onClose={() => setVerifyGradeStudent(null)}
        onVerified={() => fetchChildren()}
      />
    </>
  );
};

export default ChildrenPage;
