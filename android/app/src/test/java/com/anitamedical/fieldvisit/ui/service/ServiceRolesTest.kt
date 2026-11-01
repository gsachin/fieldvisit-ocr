package com.anitamedical.fieldvisit.ui.service

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ServiceRolesTest {
    @Test
    fun managerRolesCanSeeTheApprovalQueue() {
        assertTrue(rolesIncludeApprover("field_visitor,reporting_manager"))
        assertTrue(rolesIncludeApprover("master_data_admin"))
        assertTrue(rolesIncludeApprover("system_admin"))
    }

    @Test
    fun fieldVisitorsCannotApprove() {
        assertFalse(rolesIncludeApprover("field_visitor"))
        assertFalse(rolesIncludeApprover(""))
    }
}
